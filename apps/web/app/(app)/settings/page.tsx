import { redirect } from 'next/navigation';
import { countryOptions } from '@/lib/countries';
import { currentUser } from '@/lib/session';
import { Settings as V } from '@/views/settings';
export default async function Page() {
  const me = await currentUser();
  if (!me) redirect('/');
  return <V served={{ locale: me.locale, countries: countryOptions(me.locale) }} />;
}
