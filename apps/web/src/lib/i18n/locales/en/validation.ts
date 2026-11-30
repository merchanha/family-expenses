import type { validation as es } from '../es/validation';
import type { Messages } from '../../types';

export const validation: Messages<typeof es> = {
  generic: {
    required: 'This field is required.',
    tooShort: 'Must be at least {{min}} characters.',
    tooLong: 'Must be at most {{max}} characters.',
    min: 'Must be {{min}} or more.',
    greaterThan: 'Must be greater than {{min}}.',
    max: 'Must be {{max}} or less.',
    lessThan: 'Must be less than {{max}}.',
    email: 'Enter a valid email',
    format: 'The format is not valid.',
    choose: 'Choose an option.',
    invalid: 'Check this value.',
  },
  fields: {
    name: { required: 'Name is required' },
    householdName: { required: 'Name is required' },
    email: { required: 'Enter your email' },
    partnerEmail: { email: 'Enter a valid email' },
    password: {
      required: 'Password is required',
      tooShort: 'Password must be at least {{min}} characters',
      tooLong: 'Password must be at most {{max}} characters',
      invalid: 'Choose a different password',
    },
    description: { required: 'Description is required' },
    amount: {
      required: 'Amount is required',
      format: 'Must be a decimal amount with at most 2 decimal places',
      invalid: 'Amount must be greater than zero',
    },
    targetAmount: {
      required: 'Target amount is required',
      format: 'Must be a decimal amount with at most 2 decimal places',
      invalid: 'Amount must be greater than zero',
    },
    categoryId: { required: 'Choose a category', invalid: 'Choose a category' },
    transactionDate: { required: 'Choose a date', format: 'Choose a valid date', invalid: 'Choose a valid date' },
    contributionDate: { required: 'Choose a date', format: 'Choose a valid date', invalid: 'Choose a valid date' },
    contributorId: { required: 'Choose who contributed' },
    targetDate: { format: 'Choose a valid date', invalid: 'Choose a valid date' },
    icon: { format: 'Choose an icon' },
    color: { format: 'Choose a color' },
    displayColor: { format: 'Choose a color' },
    timezone: { invalid: 'Choose a valid timezone' },
  },
  custom: {
    passwordsMismatch: 'Passwords do not match',
    partnerEmailIsYours: "Use your partner's email, not yours",
    splitPercent: 'Use a whole number from 0 to 100',
    futureDate: "The date can't be in the future",
  },
};
