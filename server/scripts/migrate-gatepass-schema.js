import 'dotenv/config';
import mongoose from 'mongoose';

if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');

await mongoose.connect(process.env.MONGODB_URI);
try {
  // Use the native collection for the migration because legacy field names are
  // intentionally not part of the strict current Mongoose schema.
  const collection = mongoose.connection.collection('gate_pass_requests');
  const legacyRows = await collection.find({
    departure_at: { $exists: false },
    departure_date: { $exists: true },
  }).toArray();

  let migrated = 0;
  let skipped = 0;
  for (const row of legacyRows) {
    const date = String(row.departure_date || '');
    const time = String(row.departure_time || '09:00');
    const departure = new Date(`${date}T${time}:00+05:30`);
    const expectedReturn = new Date(row.expected_return_at);

    if (!Number.isFinite(departure.getTime()) || !Number.isFinite(expectedReturn.getTime())) {
      console.warn(`Skipped invalid legacy gate pass ${row._id}`);
      skipped += 1;
      continue;
    }

    await collection.updateOne(
      { _id: row._id },
      {
        $set: {
          departure_at: departure.toISOString(),
          expected_return_at: expectedReturn.toISOString(),
          return_verified_at: row.return_verified_at || null,
          updated_at: row.updated_at || row.created_at || new Date().toISOString(),
        },
        $unset: { departure_date: '', departure_time: '' },
      },
    );
    migrated += 1;
  }

  console.log(`Gate-pass migration complete. Migrated: ${migrated}; skipped: ${skipped}.`);
} finally {
  await mongoose.disconnect();
}
