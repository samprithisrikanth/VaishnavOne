import 'dotenv/config';
import mongoose from 'mongoose';
import { modelFor } from '../models/Record.js';

const collections = ['classroom_allocations', 'classroom_change_requests', 'classroom_maintenance_requests', 'classroom_audit_logs', 'classrooms'];
try {
  if (!process.env.MONGODB_URI) throw new Error('MongoDB connection is not configured.');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  for (const collection of collections) {
    const model = modelFor(collection);
    const result = await model.deleteMany({});
    const remaining = await model.countDocuments({});
    console.log(`${collection}: deleted ${result.deletedCount}, remaining ${remaining}`);
  }
} catch (error) {
  console.error(`Classroom cleanup failed (${error.name || 'connection error'}; code ${error.code || error.cause?.code || 'unavailable'}).`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
