import mongoose from 'mongoose';

const equipmentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    cameraBody: {
      type: String,
      default: 'None',
    },
    lens: {
      type: String,
      default: 'None',
    },
    lighting: {
      type: String,
      default: 'None',
    },
    support: {
      type: String,
      default: 'None',
    },
    accessory: {
      type: String,
      default: 'None',
    },
  },
  {
    timestamps: true,
  },
);

const equipmentModel = mongoose.model('Equipment', equipmentSchema);

export default equipmentModel;
