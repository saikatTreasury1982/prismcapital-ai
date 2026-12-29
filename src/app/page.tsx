import { PrismApp } from '@/components/PrismApp';
import { accessMode } from '@/server/auth';

export const dynamic = 'force-dynamic';

export default function Page() {
  return <PrismApp canSignOut={accessMode() === 'password'} />;
}
