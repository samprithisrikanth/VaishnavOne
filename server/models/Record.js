import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { collectionDefinitions } from './schemaRegistry.js';

const modelCache = new Map();

/**
 * One generic Mongoose model factory backed by explicit schemas for every
 * application collection. All references remain string IDs so records can be
 * created through the app without ObjectId conversion problems.
 */
export function modelFor(collection) {
  if (!Object.prototype.hasOwnProperty.call(collectionDefinitions, collection)) {
    throw new Error(`Unknown MongoDB collection: ${collection}`);
  }

  if (!modelCache.has(collection)) {
    const definition = collectionDefinitions[collection];
    const schema = new mongoose.Schema(
      {
        _id: { type: String, default: () => randomUUID() },
        ...definition.fields,
      },
      {
        collection,
        strict: 'throw',
        versionKey: false,
        timestamps: false,
        minimize: false,
      },
    );

    for (const index of definition.indexes || []) {
      schema.index(index.fields, index.options || {});
    }

    const modelName = `Vaishnav_${collection}`;
    const model = mongoose.models[modelName] || mongoose.model(modelName, schema);
    modelCache.set(collection, model);
  }

  return modelCache.get(collection);
}

export const COLLECTION_NAMES = Object.freeze(Object.keys(collectionDefinitions));
