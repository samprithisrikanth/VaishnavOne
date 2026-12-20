import 'dotenv/config';
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
if (!uri) throw new Error('Set MONGODB_URI or MONGO_URI before running this migration.');
await mongoose.connect(uri);
try {
  const result = await mongoose.connection.collection('classrooms').updateMany(
    { isBookable: { $exists: false } },
    { $set: { isBookable: false } },
  );
  console.log(`Classroom booking migration complete: ${result.modifiedCount} existing records set to isBookable=false.`);
} finally {
  await mongoose.disconnect();
}
