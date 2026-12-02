/** The shape of a translation namespace with every leaf widened to `string`: `en` must match `es` key for key. */
export type Messages<T> = { [K in keyof T]: T[K] extends string ? string : Messages<T[K]> };
