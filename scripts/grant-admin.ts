import 'dotenv/config';
import mongoose from 'mongoose';
import { connectMongo, User } from '../src/models';
import { writeAuditLog } from '../src/audit';
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw Error('Usage: npm run admin:grant -- existing-email@example.com');
  await connectMongo();
  const user: any = await User.findOneAndUpdate(
    { email },
    { $set: { role: 'ADMIN', accessStatus: 'approved', updatedAt: new Date() } },
    { new: true },
  )
    .select('_id email role')
    .lean();
  if (!user) throw Error('Account does not exist. Register it first.');
  await writeAuditLog({
    action: 'ADMIN_GRANTED',
    resource: 'USER_ACCESS',
    resourceId: String(user._id),
    metadata: { method: 'local-cli' },
  });
  console.log('Admin granted:', user.email);
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
