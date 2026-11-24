import { mergeErrors } from '@/components/shared/field-errors'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  createStorageTarget as create,
  updateStorageTarget as update,
} from '../../api/storage-targets-api'
import type { StorageTarget } from '@/types'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { LocalFields } from './local-fields'
import { S3Fields } from './s3-fields'
import { SftpFields } from './sftp-fields'
import { createStorageTargetFormSchema } from './storage-target-form-schema'
import type { StorageTargetFormData } from './sub-component-types'

function toFormDefaults(target: StorageTarget | undefined): StorageTargetFormData {
  if (!target) {
    return {
      name: '',
      description: '',
      status: 'active',
      type: 'local',
      localPath: '',
      s3Endpoint: '',
      s3PublicEndpoint: '',
      s3Region: '',
      s3Bucket: '',
      s3AccessKey: '',
      s3SecretKey: '',
      s3Path: '',
      sftpHost: '',
      sftpPort: 22,
      sftpUsername: '',
      sftpPrivateKey: '',
      sftpPassword: '',
      sftpPath: '',
    }
  }

  const base = {
    name: target.name,
    description: target.description ?? '',
    status: target.status,
    type: target.type,
  }

  switch (target.type) {
    case 'local':
      return {
        ...base,
        localPath: target.localPath,
        s3Endpoint: '',
        s3PublicEndpoint: '',
        s3Region: '',
        s3Bucket: '',
        s3AccessKey: '',
        s3SecretKey: '',
        s3Path: '',
        sftpHost: '',
        sftpPort: 22,
        sftpUsername: '',
        sftpPrivateKey: '',
        sftpPassword: '',
        sftpPath: '',
      }
    case 's3':
      return {
        ...base,
        localPath: '',
        s3Endpoint: target.s3Endpoint,
        s3PublicEndpoint: target.s3PublicEndpoint ?? '',
        s3Region: target.s3Region ?? '',
        s3Bucket: target.s3Bucket,
        s3AccessKey: '',
        s3SecretKey: '',
        s3Path: target.s3Path ?? '',
        sftpHost: '',
        sftpPort: 22,
        sftpUsername: '',
        sftpPrivateKey: '',
        sftpPassword: '',
        sftpPath: '',
      }
    case 'sftp':
      return {
        ...base,
        localPath: '',
        s3Endpoint: '',
        s3PublicEndpoint: '',
        s3Region: '',
        s3Bucket: '',
        s3AccessKey: '',
        s3SecretKey: '',
        s3Path: '',
        sftpHost: target.sftpHost,
        sftpPort: target.sftpPort,
        sftpUsername: target.sftpUsername,
        sftpPrivateKey: '',
        sftpPassword: '',
        sftpPath: target.sftpPath,
      }
  }
}

interface StorageTargetFormProps {
  mode: 'create' | 'edit'
  target?: StorageTarget
  onSuccess: () => void
}

function StorageTargetForm({ mode, target, onSuccess }: StorageTargetFormProps) {
  const router = useRouter()
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string[]>>({})
  const [selectedType, setSelectedType] = React.useState<'local' | 's3' | 'sftp'>(
    target?.type ?? 'local',
  )
  const abortControllerRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  function clearServerError(fieldName: string) {
    if (serverFieldErrors[fieldName]) {
      setServerFieldErrors((prev) => {
        const copy = { ...prev }
        delete copy[fieldName]
        return copy
      })
    }
  }

  const form = useForm({
    defaultValues: toFormDefaults(target),
    validators: {
      onChange: createStorageTargetFormSchema(mode),
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})

      abortControllerRef.current = new AbortController()

      let finalPort: number | undefined = undefined
      if (value.type === 'sftp' && value.sftpPort !== undefined && value.sftpPort !== '') {
        finalPort = Number(value.sftpPort)
      }

      const input = { ...value, sftpPort: finalPort }

      const result =
        mode === 'create'
          ? await create(input, abortControllerRef.current.signal)
          : await update(target!.id, input, abortControllerRef.current.signal)
      abortControllerRef.current = null

      if (!result.success) {
        setServerError(result.error)
        if (result.fieldErrors) {
          setServerFieldErrors(result.fieldErrors)
        }
        toast.error(
          result.error ||
            (mode === 'create'
              ? 'Failed to create storage target'
              : 'Failed to update storage target'),
        )
        return
      }

      toast.success(
        mode === 'create'
          ? 'Storage target created successfully'
          : 'Storage target updated successfully',
      )
      await router.invalidate()
      onSuccess()
    },
  })

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        form.handleSubmit()
      }}
      className="space-y-4"
    >
      {serverError && Object.keys(serverFieldErrors).length === 0 ? (
        <div
          role="alert"
          className="text-xs font-normal text-destructive bg-destructive/10 rounded-md p-2.5"
        >
          {serverError}
        </div>
      ) : null}

      <form.Field name="type">
        {(field) => (
          <FieldWrapper
            label="Type"
            htmlFor={field.name}
            invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
            errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
          >
            <Select
              value={field.state.value as string}
              onValueChange={(val: 'local' | 's3' | 'sftp') => {
                field.handleChange(val)
                setSelectedType(val)
                clearServerError(field.name)

                form.setFieldValue('localPath', '')
                form.setFieldValue('s3Endpoint', '')
                form.setFieldValue('s3PublicEndpoint', '')
                form.setFieldValue('s3Region', '')
                form.setFieldValue('s3Bucket', '')
                form.setFieldValue('s3AccessKey', '')
                form.setFieldValue('s3SecretKey', '')
                form.setFieldValue('s3Path', '')
                form.setFieldValue('sftpHost', '')
                form.setFieldValue('sftpPort', 22)
                form.setFieldValue('sftpUsername', '')
                form.setFieldValue('sftpPrivateKey', '')
                form.setFieldValue('sftpPassword', '')
                form.setFieldValue('sftpPath', '')
              }}
            >
              <SelectTrigger className="w-full" aria-label="Type" disabled={mode === 'edit'}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="local">Local</SelectItem>
                <SelectItem value="s3">S3</SelectItem>
                <SelectItem value="sftp" disabled>
                  SFTP (Disabled)
                </SelectItem>
              </SelectContent>
            </Select>
          </FieldWrapper>
        )}
      </form.Field>

      <form.Field name="name">
        {(field) => (
          <FieldWrapper
            label="Name"
            htmlFor={field.name}
            invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
            errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
          >
            <Input
              id={field.name}
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => {
                field.handleChange(e.target.value)
                clearServerError(field.name)
              }}
              placeholder="Local Storage Target"
            />
          </FieldWrapper>
        )}
      </form.Field>

      <form.Field name="description">
        {(field) => (
          <FieldWrapper
            label="Description"
            htmlFor={field.name}
            invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
            errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
          >
            <Textarea
              id={field.name}
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => {
                field.handleChange(e.target.value)
                clearServerError(field.name)
              }}
              placeholder="Target description..."
            />
          </FieldWrapper>
        )}
      </form.Field>

      <form.Field name="status">
        {(field) => (
          <FieldWrapper
            label="Status"
            htmlFor={field.name}
            invalid={
              field.state.meta.errors.length > 0 || !!serverFieldErrors[field.name] || undefined
            }
            errors={mergeErrors(field.state.meta.errors, serverFieldErrors[field.name])}
          >
            <Select
              value={field.state.value as string}
              onValueChange={(val: 'active' | 'inactive') => {
                field.handleChange(val)
                clearServerError(field.name)
              }}
            >
              <SelectTrigger className="w-full" aria-label="Status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </FieldWrapper>
        )}
      </form.Field>

      {selectedType === 'local' && (
        <LocalFields
          Field={form.Field}
          mode={mode}
          target={target?.type === 'local' ? target : undefined}
          serverFieldErrors={serverFieldErrors}
          clearServerError={clearServerError}
        />
      )}

      {selectedType === 's3' && (
        <S3Fields
          Field={form.Field}
          mode={mode}
          target={target?.type === 's3' ? target : undefined}
          serverFieldErrors={serverFieldErrors}
          clearServerError={clearServerError}
        />
      )}

      {selectedType === 'sftp' && (
        <SftpFields
          Field={form.Field}
          mode={mode}
          target={target?.type === 'sftp' ? target : undefined}
          serverFieldErrors={serverFieldErrors}
          clearServerError={clearServerError}
        />
      )}

      <DialogFooter className="pt-2 gap-2">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={form.state.isSubmitting}>
          {form.state.isSubmitting ? 'Saving...' : 'Save Target'}
        </Button>
      </DialogFooter>
    </form>
  )
}

interface StorageTargetModalProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  mode: 'create' | 'edit'
  target?: StorageTarget
}

export function StorageTargetModal({
  isOpen,
  onOpenChange,
  mode,
  target,
}: StorageTargetModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'Add Target' : 'Edit Target'}</DialogTitle>
        </DialogHeader>
        <div className="max-h-[75vh] overflow-y-auto no-scrollbar">
          <StorageTargetForm
            key={`${mode}-${target?.id ?? 'new'}`}
            mode={mode}
            target={target}
            onSuccess={() => onOpenChange(false)}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
