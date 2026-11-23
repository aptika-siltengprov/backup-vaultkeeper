import { z } from 'zod'

export type MultipartUploadStatus = 'open' | 'completed' | 'aborted'

export interface MultipartUploadRecord {
  id: string
  backup_job_id: string
  s3_upload_id: string
  file_name: string
  file_path: string
  object_key: string
  status: MultipartUploadStatus
  etag: string | null
  bytes_uploaded: number | null
  created_at: string
  updated_at: string
  completed_at: string | null
  aborted_at: string | null
}

export const initiateMultipartUploadSchema = z.object({
  file_name: z.string().trim().min(1, 'file_name is required'),
  content_type: z.string().trim().min(1).optional(),
})

export type InitiateMultipartUploadInput = z.infer<typeof initiateMultipartUploadSchema>

export const signMultipartPartsSchema = z.object({
  part_numbers: z
    .array(z.number().int().min(1).max(10000))
    .min(1, 'part_numbers must contain at least 1 part number')
    .max(100, 'part_numbers must contain at most 100 part numbers')
    .refine((nums) => new Set(nums).size === nums.length, {
      message: 'part_numbers must be unique',
    }),
})

export type SignMultipartPartsInput = z.infer<typeof signMultipartPartsSchema>

export const completeMultipartUploadSchema = z.object({
  parts: z
    .array(
      z.object({
        part_number: z.number().int().min(1).max(10000),
        etag: z.string().trim().min(1, 'etag is required'),
      }),
    )
    .min(1, 'parts must contain at least 1 entry')
    .refine((parts) => new Set(parts.map((p) => p.part_number)).size === parts.length, {
      message: 'parts must have unique part_number values',
    }),
})

export type CompleteMultipartUploadInput = z.infer<typeof completeMultipartUploadSchema>

export interface InitiateMultipartUploadResponse {
  upload_id: string
  file_path: string
  status: MultipartUploadStatus
}

export interface SignedMultipartPart {
  part_number: number
  upload_url: string
  method: 'PUT'
}

export interface SignMultipartPartsResponse {
  upload_id: string
  expires_at: string
  parts: SignedMultipartPart[]
}

export interface CompleteMultipartUploadResponse {
  upload_id: string
  file_path: string
  etag: string
  bytes_uploaded: number
}

export interface AbortMultipartUploadResponse {
  upload_id: string
  status: 'aborted'
}
