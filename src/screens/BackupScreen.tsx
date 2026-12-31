import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';

import { stopAiRequests } from '@/ai/useAiRequest';
import { describeContents, makeBackup, readBackup, type Backup } from '@/backup/backup';
import { pickBackup, saveBackup, sendBackup } from '@/backup/backupFile';
import { deleteEverything } from '@/backup/deleteEverything';
import { restoreBackup } from '@/backup/replaceData';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { DeleteButton } from '@/components/DeleteButton';
import { ErrorText, FieldLabel, HelpText } from '@/components/FieldText';
import { Row } from '@/components/Row';
import { formatDate } from '@/diary/dates';
import { useGoBack } from '@/hooks/useGoBack';
import { useToday } from '@/hooks/useToday';
import { formatNumber, t } from '@/i18n';
import { toDateString } from '@/nutrition/profile';
import { useRestart } from '@/storage/RestartProvider';
import { useWorkouts } from '@/workouts/WorkoutProvider';

import { BodyText, Heading, Screen } from './Screen';

type Part = 'backup' | 'restore' | 'delete';
type Message = { part: Part; text: string; failed: boolean };
type Found = { backup: Backup; leftOut: number };

const PROBLEMS = {
  notABackup: 'This is not a Photo Gym backup, or it is damaged. Nothing was changed.',
  newer: 'This backup was made by a newer Photo Gym. Update the app first.',
  tooLarge: 'This file is too large to be a Photo Gym backup.',
};

/** Also opens before setup, for people with a new phone. */
export function BackupScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const restart = useRestart();
  const { discard } = useWorkouts();
  const [message, setMessage] = useState<Message | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [working, setWorking] = useState(false);
  const busy = useRef(false);

  /** One thing at a time, so a double tap counts once. */
  const run = async (part: Part, problem: string, work: () => Promise<string | null>) => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setMessage(null);
    try {
      const text = await work();
      if (text !== null) setMessage({ part, text, failed: false });
    } catch (error) {
      const text = error instanceof Refused ? error.message : problem;
      setMessage({ part, text, failed: true });
    }
    busy.current = false;
    setWorking(false);
  };

  const back = (to: 'send' | 'save') =>
    run('backup', t('The backup could not be made. Try again.'), async () => {
      const now = new Date();
      const { backup, leftOut } = await makeBackup(db, now);
      const text = JSON.stringify(backup);
      const missing = leftOut > 0 ? t('{n} damaged items could not be included.', { n: leftOut }) : '';
      if (to === 'send') {
        await sendBackup(text, now);
        return missing || null;
      }
      if ((await saveBackup(text, now)) === 'cancelled') return null;
      return `${t('Backup saved.')} ${missing}`.trim();
    });

  const choose = () =>
    run('restore', t('This file could not be opened. Try again.'), async () => {
      setFound(null);
      const picked = await pickBackup();
      if (picked === 'cancelled') return null;
      if (picked === 'tooLarge') throw new Refused(t(PROBLEMS.tooLarge));
      const result = readBackup(picked.text);
      if (!result.ok) throw new Refused(t(PROBLEMS[result.reason]));
      setFound(result);
      return null;
    });

  /** Nothing from before may stay on a page, or be saved after this. */
  const startAgain = () => {
    // Also stops the rest timer and its notice.
    discard();
    restart();
    router.dismissTo('/');
  };

  const restore = ({ backup }: Found) =>
    run('restore', t('Nothing was changed. Try again.'), async () => {
      stopAiRequests();
      await restoreBackup(db, backup);
      startAgain();
      return null;
    });

  const deleteAll = () =>
    run('delete', t('Your data could not be deleted. Try again.'), async () => {
      stopAiRequests();
      await deleteEverything(db);
      startAgain();
      return null;
    });

  const messageFor = (part: Part) =>
    message?.part === part &&
    (message.failed ? (
      <ErrorText>{message.text}</ErrorText>
    ) : (
      <HelpText live>{message.text}</HelpText>
    ));

  return (
    <Screen title={t('Backup and data')} onBack={useGoBack()}>
      <Heading>{t('Back up')}</Heading>
      <BodyText>
        {t('A backup has your profile, targets, diary, foods, steps, workouts, weights and chat. It does not have your AI key.')}
      </BodyText>
      <BodyText>
        {t('The file is not locked. Anyone who has it can read it, so keep it somewhere private.')}
      </BodyText>
      <Button
        title={t('Send backup')}
        icon="share-outline"
        primary
        disabled={working}
        onPress={() => void back('send')}
      />
      <HelpText>{t('For example to Google Drive or your email.')}</HelpText>
      <Button
        title={t('Save on this phone')}
        icon="download-outline"
        disabled={working}
        onPress={() => void back('save')}
      />
      <HelpText>{t('Android may ask you to choose or make a folder first, such as “Photo Gym”.')}</HelpText>
      {messageFor('backup')}

      <Heading>{t('Restore')}</Heading>
      <Button
        title={t('Choose a backup file')}
        icon="folder-open-outline"
        disabled={working}
        onPress={() => void choose()}
      />
      {found && (
        <FoundBackup
          found={found}
          working={working}
          onRestore={() => void restore(found)}
          onCancel={() => {
            setFound(null);
            setMessage(null);
          }}
        />
      )}
      {messageFor('restore')}

      <Heading>{t('Delete')}</Heading>
      <BodyText>
        {t('This deletes your profile, diary, foods, steps, workouts, weights, chat and AI key from this phone. It cannot be undone.')}
      </BodyText>
      <BodyText>
        {t('Backups you saved, steps in Health Connect, and anything already sent to an AI company are not deleted.')}
      </BodyText>
      <DeleteButton
        title={t('Delete all my data')}
        question={t('Delete everything in Photo Gym?')}
        confirmTitle={t('Yes, delete everything')}
        keepTitle={t('Keep my data')}
        disabled={working}
        onDelete={() => void deleteAll()}
      />
      {messageFor('delete')}
    </Screen>
  );
}

/** Its message is meant for the person. */
class Refused extends Error {}

type FoundProps = {
  found: Found;
  working: boolean;
  onRestore: () => void;
  onCancel: () => void;
};

function FoundBackup({ found, working, onRestore, onCancel }: FoundProps) {
  const today = useToday();
  const contents = describeContents(found.backup);
  const day = toDateString(new Date(contents.madeAt));
  return (
    <Card kind="tinted">
      <FieldLabel>{t('Backup from {day}', { day: formatDate(day, today) })}</FieldLabel>
      <Row label={t('Profile')} value={contents.hasProfile ? t('Yes') : t('No')} />
      <Row label={t('Days with food')} value={formatNumber(contents.diaryDays)} />
      <Row label={t('Your own foods')} value={formatNumber(contents.ownFoods)} />
      <Row label={t('Days with steps')} value={formatNumber(contents.stepDays)} />
      <Row label={t('Weights')} value={formatNumber(contents.weights)} />
      <Row label={t('Workouts')} value={formatNumber(contents.workouts)} />
      <Row label={t('Chat messages')} value={formatNumber(contents.chatMessages)} />
      {found.leftOut > 0 && (
        <ErrorText>{t('{n} damaged items in this file will be left out.', { n: found.leftOut })}</ErrorText>
      )}
      <BodyText>{t('This replaces everything in Photo Gym on this phone.')}</BodyText>
      <Button title={t('Replace my data')} primary disabled={working} onPress={onRestore} />
      <Button title={t('Cancel')} disabled={working} onPress={onCancel} />
    </Card>
  );
}
