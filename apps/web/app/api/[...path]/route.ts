import { after } from 'next/server';
import { background } from '@nexusfera/core/event-system/bus';
import { handleApi } from '@nexusfera/modules/api/routes';
background.run = (work) => after(() => work);
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
export { handleApi as GET, handleApi as POST, handleApi as PUT, handleApi as PATCH, handleApi as DELETE, handleApi as OPTIONS };
