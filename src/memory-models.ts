import mongoose from 'mongoose';
const photo = new mongoose.Schema(
  { id: String, format: String, width: Number, height: Number },
  { _id: false },
);
const memory = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    date: { day: Number, month: Number, year: Number },
    content: { type: String, default: '' },
    photos: { type: [photo], default: [] },
  },
  { timestamps: true, collection: 'story_memories' },
);
memory.index({ userId: 1, 'date.year': 1, 'date.month': 1, 'date.day': 1 });
const movie = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    title: String,
    scenes: [{ memoryId: String, photoId: String, caption: String, seconds: Number }],
    style: String,
    ratio: String,
    status: String,
    progress: Number,
    error: String,
    duration: Number,
  },
  { timestamps: true, collection: 'story_movies' },
);
export const MemoryModel = (mongoose.models.StoryMemory ||
  mongoose.model('StoryMemory', memory)) as mongoose.Model<any>;
export const MovieModel = (mongoose.models.StoryMovie ||
  mongoose.model('StoryMovie', movie)) as mongoose.Model<any>;
