import { useQuery } from '@tanstack/react-query';
import { savingsKeys } from '@/features/savings/application/savings-keys';
import { listSavingsGoals } from '@/features/savings/infrastructure/savings-api';

export function useSavingsGoals() {
  return useQuery({ queryKey: savingsKeys.goals(), queryFn: listSavingsGoals });
}
