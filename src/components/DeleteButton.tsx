import { useState } from 'react';

import { Button } from './Button';
import { Card } from './Card';
import { FieldLabel } from './FieldText';

import { t } from '@/i18n';

type Props = {
  question: string;
  disabled: boolean;
  onDelete: () => void;
  title?: string;
  confirmTitle?: string;
  keepTitle?: string;
};

/** Asks before deleting. */
export function DeleteButton({
  question,
  disabled,
  onDelete,
  title = t('Delete'),
  confirmTitle = t('Delete food'),
  keepTitle = t('Keep it'),
}: Props) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <Button title={title} disabled={disabled} onPress={() => setAsking(true)} />;
  return (
    <Card kind="tinted">
      <FieldLabel>{question}</FieldLabel>
      <Button title={confirmTitle} disabled={disabled} onPress={onDelete} />
      <Button title={keepTitle} disabled={disabled} onPress={() => setAsking(false)} />
    </Card>
  );
}
