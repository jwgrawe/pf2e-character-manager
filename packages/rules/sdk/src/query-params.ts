/** Query params as the router holds them: a name to one value or several. Anything else under a name is ignored. */
export type QueryParams = Readonly<Record<string, ReadonlyArray<string> | number | string | undefined>>;
