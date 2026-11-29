// Gives every existing account a customer ID (RAS-1001, RAS-1002 …) in sign-up order.
// New accounts get one automatically when they are created (see models.js).
const { User, nextCustomerId } = require('../models');
async function assignMissingCustomerIds() {
  const missing = await User.find({ customerId: { $exists: false } }).select('_id').sort({ createdAt: 1, _id: 1 }).lean();
  for (const { _id } of missing) {
    const customerId = await nextCustomerId();
    await User.updateOne({ _id, customerId: { $exists: false } }, { $set: { customerId } });
  }
  return missing.length;
}
module.exports = { assignMissingCustomerIds };
