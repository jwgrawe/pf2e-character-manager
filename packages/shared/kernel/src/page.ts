import * as z from 'zod';

import { Pg } from './pg';

/** The last page a request may ask for: past it the offset leaves what the database counts in. */
const MAX_PAGE = 1_000_000;

/** A page of a list, counted from 1. A query string carries it as text, so it is coerced. */
export const PageNumber = z.coerce.number().int().min(1).max(MAX_PAGE).brand<'PageNumber'>();

export type PageNumber = z.infer<typeof PageNumber>;

/** How many entries a page holds. */
export const PageSize = Pg.integer().min(1).brand<'PageSize'>();

export type PageSize = z.infer<typeof PageSize>;

/** The first page. */
export const FIRST_PAGE: PageNumber = PageNumber.parse(1);
