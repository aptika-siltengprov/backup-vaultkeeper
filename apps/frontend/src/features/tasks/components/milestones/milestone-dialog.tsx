import { mergeErrors } from '@/components/shared/field-errors'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useForm } from '@tanstack/react-form'
import { useState, useEffect } from 'react'
import { createMilestone, updateMilestone } from '../../api/milestones-api'
import { milestoneFormSchema } from '../../schemas/milestone-form-schema'
import type { MilestoneWithCounts } from '../../types/milestone'
import { toast } from 'sonner'

export interface MilestoneDialogProps {
  open: boolean
  projectId: number
  editingMilestone: MilestoneWithCounts | null
  onOpenChange: (open: boolean) => void
  onSuccess: () => Promise<void>
}

export function MilestoneDialog({
  open,
  projectId,
  editingMilestone,
  onOpenChange,
  onSuccess,
}: MilestoneDialogProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string[]>>({})

  const form = useForm({
    defaultValues: {
      name: editingMilestone?.name ?? '',
      targetDate: editingMilestone?.targetDate ?? '',
    },
    validators: {
      onSubmit: milestoneFormSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null)
      setServerFieldErrors({})

      const trimmedName = value.name.trim()
      const targetDate = value.targetDate.trim() ? value.targetDate.trim() : null

      if (editingMilestone) {
        const result = await updateMilestone(editingMilestone.id, {
          name: trimmedName,
          targetDate,
        })
        if (!result.success) {
          setServerError(result.error)
          if (result.fieldErrors) {
            setServerFieldErrors(result.fieldErrors)
          }
          return
        }
        toast.success('Milestone updated')
        handleOpenChange(false)
        await onSuccess()
        return
      }

      const result = await createMilestone(projectId, {
        name: trimmedName,
        targetDate,
      })
      if (!result.success) {
        setServerError(result.error)
        if (result.fieldErrors) {
          setServerFieldErrors(result.fieldErrors)
        }
        return
      }
      toast.success('Milestone created')
      handleOpenChange(false)
      await onSuccess()
    },
  })

  const handleOpenChange = (nextOpen: boolean) => {
    if (!form.state.isSubmitting) {
      if (!nextOpen) {
        setServerError(null)
        setServerFieldErrors({})
      }
      onOpenChange(nextOpen)
    }
  }

  useEffect(() => {
    if (open) {
      form.reset({
        name: editingMilestone?.name ?? '',
        targetDate: editingMilestone?.targetDate ?? '',
      })
    }
  }, [open, editingMilestone]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editingMilestone ? 'Edit milestone' : 'New milestone'}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation()
            void form.handleSubmit()
          }}
          className="space-y-4"
        >
          {serverError && Object.keys(serverFieldErrors).length === 0 ? (
            <p role="alert" className="text-xs text-destructive">
              {serverError}
            </p>
          ) : null}

          <form.Field name="name">
            {(field) => {
              const errors = mergeErrors(field.state.meta.errors, serverFieldErrors.name)
              return (
                <FieldWrapper
                  label="Name"
                  htmlFor="milestone-name"
                  errors={errors}
                  invalid={errors.length > 0}
                >
                  <Input
                    id="milestone-name"
                    name={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    placeholder="e.g. v1.0 Launch"
                    maxLength={100}
                    autoFocus
                  />
                </FieldWrapper>
              )
            }}
          </form.Field>

          <form.Field name="targetDate">
            {(field) => {
              const errors = mergeErrors(field.state.meta.errors, serverFieldErrors.targetDate)
              return (
                <FieldWrapper
                  label="Target date (optional)"
                  htmlFor="milestone-target-date"
                  errors={errors}
                  invalid={errors.length > 0}
                >
                  <Input
                    id="milestone-target-date"
                    name={field.name}
                    type="date"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                </FieldWrapper>
              )
            }}
          </form.Field>

          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {editingMilestone ? 'Save' : 'Create milestone'}
                </Button>
              </DialogFooter>
            )}
          </form.Subscribe>
        </form>
      </DialogContent>
    </Dialog>
  )
}
