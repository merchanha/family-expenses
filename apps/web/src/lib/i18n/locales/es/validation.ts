/**
 * Form validation copy, chosen by Zod issue kind + field (PO #63). The shared schemas keep their
 * English, developer-facing messages; the web never shows them. Web-only rules use keys under `custom`.
 */
export const validation = {
  generic: {
    required: 'Completá este campo.',
    tooShort: 'Tiene que tener al menos {{min}} caracteres.',
    tooLong: 'Puede tener hasta {{max}} caracteres.',
    min: 'Tiene que ser mayor o igual a {{min}}.',
    greaterThan: 'Tiene que ser mayor a {{min}}.',
    max: 'Tiene que ser menor o igual a {{max}}.',
    lessThan: 'Tiene que ser menor a {{max}}.',
    email: 'Ingresá un email válido.',
    format: 'El formato no es válido.',
    choose: 'Elegí una opción.',
    invalid: 'Revisá este dato.',
  },
  fields: {
    name: { required: 'El nombre es obligatorio.' },
    householdName: { required: 'El nombre es obligatorio.' },
    email: { required: 'Ingresá tu email.' },
    partnerEmail: { email: 'Ingresá un email válido.' },
    password: {
      required: 'Ingresá tu contraseña.',
      tooShort: 'La contraseña tiene que tener al menos {{min}} caracteres.',
      tooLong: 'La contraseña puede tener hasta {{max}} caracteres.',
      invalid: 'Elegí otra contraseña.',
    },
    description: { required: 'La descripción es obligatoria.' },
    amount: {
      required: 'Ingresá un monto.',
      format: 'Ingresá un monto con hasta 2 decimales.',
      invalid: 'El monto tiene que ser mayor a 0.',
    },
    targetAmount: {
      required: 'Ingresá el monto objetivo.',
      format: 'Ingresá un monto con hasta 2 decimales.',
      invalid: 'El monto tiene que ser mayor a 0.',
    },
    categoryId: { required: 'Elegí una categoría.', invalid: 'Elegí una categoría.' },
    transactionDate: { required: 'Elegí una fecha.', format: 'Elegí una fecha válida.', invalid: 'Elegí una fecha válida.' },
    contributionDate: { required: 'Elegí una fecha.', format: 'Elegí una fecha válida.', invalid: 'Elegí una fecha válida.' },
    contributorId: { required: 'Elegí quién aportó.' },
    targetDate: { format: 'Elegí una fecha válida.', invalid: 'Elegí una fecha válida.' },
    icon: { format: 'Elegí un ícono.' },
    color: { format: 'Elegí un color.' },
    displayColor: { format: 'Elegí un color.' },
    timezone: { invalid: 'Elegí una zona horaria válida.' },
  },
  custom: {
    passwordsMismatch: 'Las contraseñas no coinciden.',
    partnerEmailIsYours: 'Usá el email de tu pareja, no el tuyo.',
    splitPercent: 'Usá un número entero de 0 a 100.',
    futureDate: 'La fecha no puede ser futura.',
  },
};
