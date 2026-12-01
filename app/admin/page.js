import { isAdmin } from '@/lib/auth';
import { todayBolivia } from '@/lib/dates';
import Login from './Login';
import Editor from './Editor';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Panel del programador' };

export default async function AdminPage() {
  if (!(await isAdmin())) return <Login />;
  return <Editor token={process.env.CALENDAR_TOKEN || ''} today={todayBolivia()} />;
}
