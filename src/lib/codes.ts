// Random codes. No 0/O or 1/I, so codes read aloud at the door aren't mistaken.
// The database makes the real ones; the demo store uses these.
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomCode(length: number) {
  return Array.from({ length }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
}

/** Like the database's new_ticket_code(): WTV-7K2Q-91XZ. */
export const ticketCode = () => `WTV-${randomCode(4)}-${randomCode(4)}`;

/** Like the database's new_door_code(): 8 characters. */
export const doorCode = () => randomCode(8);
