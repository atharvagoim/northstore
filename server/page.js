import { z } from 'zod';

// Lists are sent a page at a time. `page` starts at 1.
export const pageNumber = z.string().regex(/^[1-9]\d{0,4}$/, 'Invalid page').transform(Number).default(1);
export const pageInfo = (page, size, total) => ({ page, pages: Math.max(1, Math.ceil(total / size)), total });
export const slicePage = (list, page, size) => list.slice((page - 1) * size, page * size);
