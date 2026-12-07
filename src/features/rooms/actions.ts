'use server';

import { revalidatePath } from 'next/cache';
import { getLocale } from 'next-intl/server';
import { requireUser } from '@/features/auth';
import { redirect } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';
import {
  createEquipment,
  createRoom,
  createSite,
  deleteEquipment,
  deleteSite,
  removeRoom,
  renameEquipment,
  RoomsError,
  updateRoom,
  updateSite,
} from './administration';

export type RoomsState = {
  error?: RoomsError['code'] | 'generic';
  done?: boolean;
  /** A room with bookings was deactivated instead of deleted. */
  deactivated?: boolean;
  created?: boolean;
};

const text = (f: FormData, key: string) => {
  const v = f.get(key);
  return typeof v === 'string' ? v : undefined;
};

async function run(
  change: (actor: Awaited<ReturnType<typeof requireUser>>) => Promise<Partial<RoomsState>>,
): Promise<RoomsState> {
  const actor = await requireUser();
  try {
    const extra = await change(actor);
    revalidatePath('/', 'layout');
    return { done: true, ...extra };
  } catch (e) {
    const error: NonNullable<RoomsState['error']> = e instanceof RoomsError ? e.code : 'generic';
    return { error };
  }
}

// ---- sites ----
const siteFields = (f: FormData) => ({
  id: text(f, 'id'),
  name: text(f, 'name'),
  timezone: text(f, 'timezone'),
  address: text(f, 'address'),
});

export async function saveSiteAction(_p: RoomsState, f: FormData): Promise<RoomsState> {
  return run(async (actor) => {
    if (text(f, 'id')) await updateSite(getDb(), actor, siteFields(f));
    else await createSite(getDb(), actor, siteFields(f));
    return {};
  });
}

export async function deleteSiteAction(_p: RoomsState, f: FormData): Promise<RoomsState> {
  return run(async (actor) => {
    await deleteSite(getDb(), actor, { id: text(f, 'id') });
    return {};
  });
}

// ---- equipment ----
export async function saveEquipmentAction(_p: RoomsState, f: FormData): Promise<RoomsState> {
  return run(async (actor) => {
    const input = { id: text(f, 'id'), name: text(f, 'name') };
    if (input.id) await renameEquipment(getDb(), actor, input);
    else await createEquipment(getDb(), actor, input);
    return {};
  });
}

export async function deleteEquipmentAction(_p: RoomsState, f: FormData): Promise<RoomsState> {
  return run(async (actor) => {
    await deleteEquipment(getDb(), actor, { id: text(f, 'id') });
    return {};
  });
}

// ---- rooms ----
const roomFields = (f: FormData) => ({
  id: text(f, 'id'),
  siteId: text(f, 'siteId'),
  name: text(f, 'name'),
  capacity: text(f, 'capacity'),
  floor: text(f, 'floor'),
  description: text(f, 'description'),
  openFrom: text(f, 'openFrom'),
  openTo: text(f, 'openTo'),
  active: f.get('active') === 'on',
  equipmentIds: f.getAll('equipmentId').filter((v): v is string => typeof v === 'string'),
  rules: {
    minDurationMinutes: text(f, 'minDurationMinutes'),
    maxDurationMinutes: text(f, 'maxDurationMinutes'),
    minNoticeMinutes: text(f, 'minNoticeMinutes'),
    maxAdvanceDays: text(f, 'maxAdvanceDays'),
  },
});

export async function saveRoomAction(_p: RoomsState, f: FormData): Promise<RoomsState> {
  const locale = await getLocale();
  const creating = !text(f, 'id');
  const state = await run(async (actor) => {
    if (creating) await createRoom(getDb(), actor, roomFields(f));
    else await updateRoom(getDb(), actor, roomFields(f));
    return { created: creating };
  });
  // S5: fixed internal target.
  if (state.created) redirect({ href: '/rooms', locale });
  return state;
}

export async function removeRoomAction(_p: RoomsState, f: FormData): Promise<RoomsState> {
  const locale = await getLocale();
  let outcome: 'deleted' | 'deactivated' | undefined;
  const state = await run(async (actor) => {
    outcome = await removeRoom(getDb(), actor, { id: text(f, 'id') });
    return { deactivated: outcome === 'deactivated' };
  });
  if (outcome === 'deleted') redirect({ href: '/rooms', locale });
  return state;
}
