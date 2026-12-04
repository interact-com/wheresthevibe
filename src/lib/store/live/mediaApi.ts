import type { SupabaseClient } from '@supabase/supabase-js';

import { base64ToBytes, randomId } from '../../photo';
import type { CoverPhoto } from '../types';
import { check } from './result';

const PHOTO_BUCKET = 'event-photos';

/** Cover photos in Supabase Storage. */
export function createMediaApi(client: SupabaseClient) {
  return {
    /** Each host uploads into a folder named after their user id (the storage rules check this). */
    uploadCover: async (userId: string, photo: CoverPhoto) => {
      const path = `${userId}/${randomId()}.jpg`;
      check(
        await client.storage.from(PHOTO_BUCKET).upload(path, base64ToBytes(photo.base64), { contentType: 'image/jpeg', upsert: false }),
      );
      return client.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
    },
  };
}
