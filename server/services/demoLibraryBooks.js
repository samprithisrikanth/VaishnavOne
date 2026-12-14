import { modelFor } from '../models/Record.js';

const demoTitles = [
  ['biology-2e', 'Biology 2e', 'Biology', 'https://openstax.org/details/books/biology-2e'],
  ['chemistry-2e', 'Chemistry 2e', 'Chemistry', 'https://openstax.org/details/books/chemistry-2e'],
  ['college-physics-2e', 'College Physics 2e', 'Physics', 'https://openstax.org/details/books/college-physics-2e'],
  ['psychology-2e', 'Psychology 2e', 'Psychology', 'https://openstax.org/details/books/psychology-2e'],
  ['calculus-volume-1', 'Calculus Volume 1', 'Mathematics', 'https://openstax.org/details/books/calculus-volume-1'],
  ['principles-economics-3e', 'Principles of Economics 3e', 'Economics', 'https://openstax.org/details/books/principles-economics-3e'],
  ['introduction-sociology-3e', 'Introduction to Sociology 3e', 'Sociology', 'https://openstax.org/details/books/introduction-sociology-3e'],
  ['us-history', 'U.S. History', 'History', 'https://openstax.org/details/books/us-history'],
  ['anatomy-and-physiology', 'Anatomy and Physiology', 'Health Sciences', 'https://openstax.org/details/books/anatomy-and-physiology'],
  ['college-algebra-2e', 'College Algebra 2e', 'Mathematics', 'https://openstax.org/details/books/college-algebra-2e'],
];

async function onlineBook(title) {
  try {
    const query = new URLSearchParams({ title, fields: 'title,author_name,isbn,cover_i,first_publish_year', limit: '1' });
    const response = await fetch(`https://openlibrary.org/search.json?${query}`, { signal: AbortSignal.timeout(3500) });
    if (!response.ok) return null;
    const result = await response.json();
    return result.docs?.[0] || null;
  } catch { return null; }
}

let seedPromise;
export async function seedDemoLibraryBooksWhenEmpty() {
  if (!seedPromise) seedPromise = seed();
  try { return await seedPromise; } finally { seedPromise = undefined; }
}

async function seed() {
  const Book = modelFor('library_books');
  if (await Book.countDocuments({ status: { $ne: 'inactive' } })) return;
  const online = await Promise.all(demoTitles.map(([, title]) => onlineBook(title)));
  const now = new Date().toISOString();
  const usedIsbns = new Set();
  const books = demoTitles.map(([slug, fallbackTitle, category, source_url], index) => {
    const found = online[index];
    const candidateIsbn = found?.isbn?.find((value) => (/^\d{9}[\dX]$|^\d{13}$/).test(value) && !usedIsbns.has(value));
    if (candidateIsbn) usedIsbns.add(candidateIsbn);
    return {
      _id: `demo-openstax-${slug}`,
      title: fallbackTitle,
      author: found?.author_name?.slice(0, 3).join(', ') || 'OpenStax',
      isbn: candidateIsbn,
      category,
      publisher: 'OpenStax',
      publication_year: Number(found?.first_publish_year) || undefined,
      shelf_location: 'Open educational collection',
      description: 'Open educational textbook. View the source page for details and access options.',
      image_url: found?.cover_i ? `https://covers.openlibrary.org/b/id/${found.cover_i}-M.jpg` : '',
      source_url,
      is_demo: true,
      total_copies: 3,
      available_copies: 3,
      status: 'active',
      created_by: 'system-demo-seed',
      created_at: now,
      updated_at: now,
    };
  });
  await Book.insertMany(books, { ordered: false });
}
