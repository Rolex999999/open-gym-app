import { Button } from '@/components/Button';
import { ErrorText } from '@/components/FieldText';
import { t } from '@/i18n';

import type { Problem } from './usePackagedFood';

type Props = { problem: Problem; onTypeIn: (start: NonNullable<Problem['typeIn']>) => void };

/** Says why a product could not be opened, and offers to type it in. */
export function ProductProblem({ problem: { message, typeIn }, onTypeIn }: Props) {
  return (
    <>
      <ErrorText>{message}</ErrorText>
      {typeIn && (
        <Button title={typeIn.name ? t('Type in {food}', { food: typeIn.name }) : t('Type in this product')} onPress={() => onTypeIn(typeIn)} />
      )}
    </>
  );
}
