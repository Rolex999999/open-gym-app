import type { Db } from '@/storage/db';

export type ChatMessage = {
  id: number;
  from: 'person' | 'ai';
  text: string;
  /** The person's details went along, so the text may repeat them. */
  usedDetails: boolean;
};

type Row = { id: number; sender: string; text: string; used_details: number };

const NEWEST = 200;

/** Oldest first. */
export async function loadChat(db: Db): Promise<ChatMessage[]> {
  const rows = await db.getAllAsync<Row>(
    `SELECT id, sender, text, used_details FROM chat_messages
     WHERE sender IN ('person', 'ai') ORDER BY id DESC LIMIT ?`,
    NEWEST,
  );
  return rows.reverse().map(({ id, sender, text, used_details }) => ({
    id,
    from: sender as ChatMessage['from'],
    text,
    usedDetails: used_details === 1,
  }));
}

/** One statement, so either both are stored or neither. */
export async function saveExchange(
  db: Db,
  question: string,
  answer: string,
  usedDetails: boolean,
): Promise<void> {
  const used = usedDetails ? 1 : 0;
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO chat_messages (sender, text, used_details, sent_at)
     VALUES ('person', ?, ?, ?), ('ai', ?, ?, ?)`,
    question,
    used,
    now,
    answer,
    used,
    now,
  );
}

export async function clearChat(db: Db): Promise<void> {
  await db.runAsync('DELETE FROM chat_messages');
}
