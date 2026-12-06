import { z } from 'zod';

export const createProductSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(140),
    description: z.string().trim().max(2000).optional().default(''),
    pricePaise: z.number().int().positive('pricePaise must be a positive integer'),
    category: z.string().trim().min(2).max(60).toLowerCase(),
    sku: z.string().trim().min(3).max(40).toUpperCase(),
    initialStock: z.number().int().min(0),
  }),
});

export const listProductsSchema = z.object({
  query: z.object({
    category: z.string().trim().toLowerCase().optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  }),
});

export const productIdSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid product ID'),
  }),
});

export type CreateProductInput = z.infer<typeof createProductSchema>['body'];
export type ListProductsQuery = z.infer<typeof listProductsSchema>['query'];
