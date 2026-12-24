import { redirect } from 'next/navigation';
import { countryOptions } from '@/lib/countries';
import { currentUser, visitorLocale } from '@/lib/session';
import { Landing } from '@/views/landing';
// Country names and today's date are computed on the server and passed down, so the first client
// render matches the server HTML exactly. Intl.DisplayNames ordering differs between Node and the
// browser, which otherwise reshuffles the country <select> on hydration (React error #418).
export default async function Page() {
  if (await currentUser()) redirect('/home');
  const loc = await visitorLocale();
  return <Landing locale={loc} countries={countryOptions(loc)} today={new Date().toISOString().slice(0, 10)} />;
}
