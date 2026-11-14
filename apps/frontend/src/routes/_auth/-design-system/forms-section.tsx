import { CronScheduleField } from '@/components/shared/cron-schedule-field'
import { EmojiPicker } from '@/components/shared/emoji-picker'
import { FieldWrapper } from '@/components/shared/field-wrapper'
import { TagInput } from '@/components/shared/tag-input'
import { Button } from '@/components/ui/button'
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon } from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ComponentShowcase, SectionCard } from './section-card'
import {
  RiCheckLine,
  RiFileCopyLine,
  RiFolderLine,
  RiLockPasswordLine,
  RiSearchLine,
} from '@remixicon/react'
import * as React from 'react'

export function FormsSection() {
  // CronScheduleField state
  const [cronValue, setCronValue] = React.useState<string | null>('0 2 * * *')
  const [cronError, setCronError] = React.useState<string | null>(null)

  // TagInput state
  const [tags, setTags] = React.useState<string[]>(['production', 's3-primary', 'daily'])

  // EmojiPicker state
  const [selectedEmoji, setSelectedEmoji] = React.useState('📦')

  // Interactive form demo state
  const [showValidationErrors, setShowValidationErrors] = React.useState(false)
  const [copiedKey, setCopiedKey] = React.useState(false)

  const handleCopySample = () => {
    setCopiedKey(true)
    setTimeout(() => setCopiedKey(false), 2000)
  }

  return (
    <SectionCard
      id="section-forms"
      title="Forms & Inputs"
      description="Field primitives, input groups, validation wrappers, and domain scheduling inputs"
      badge="Form System"
    >
      <div className="space-y-8">
        <ComponentShowcase
          title="Input & Textarea Primitives"
          description="Default, placeholder, disabled, and aria-invalid states"
          tags={['Input', 'Textarea', 'States']}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="input-default">Default Input</Label>
                <Input
                  id="input-default"
                  placeholder="Enter target name..."
                  defaultValue="production-cluster"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="input-disabled">Disabled Input</Label>
                <Input
                  id="input-disabled"
                  disabled
                  placeholder="Disabled field"
                  defaultValue="readonly-value"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="input-invalid" className="text-destructive">
                  Invalid Input (aria-invalid)
                </Label>
                <Input
                  id="input-invalid"
                  aria-invalid="true"
                  defaultValue="invalid url format://"
                />
                <p className="text-[11px] text-destructive">Please enter a valid RFC 3986 URL</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="textarea-default">Textarea</Label>
                <Textarea
                  id="textarea-default"
                  placeholder="Notes or description regarding this storage target..."
                  defaultValue="Primary cold storage replication bucket for daily snapshots."
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="textarea-invalid" className="text-destructive">
                  Textarea (Invalid State)
                </Label>
                <Textarea
                  id="textarea-invalid"
                  aria-invalid="true"
                  defaultValue="SSH private key header missing"
                />
              </div>
            </div>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Select Dropdowns"
          description="Radix-powered select with grouped items, placeholder, and disabled items"
          tags={['Select', 'Radix']}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Storage Target Type</Label>
              <Select defaultValue="s3">
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select target type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>Object Storage</SelectLabel>
                    <SelectItem value="s3">Amazon S3 / S3-Compatible</SelectItem>
                    <SelectItem value="r2">Cloudflare R2</SelectItem>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Direct Server</SelectLabel>
                    <SelectItem value="sftp">SFTP (SSH File Transfer)</SelectItem>
                    <SelectItem value="local">Local Filesystem Target</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Retention Policy</Label>
              <Select defaultValue="30">
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Retention days" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">Keep for 7 days</SelectItem>
                  <SelectItem value="30">Keep for 30 days (Recommended)</SelectItem>
                  <SelectItem value="90">Keep for 90 days</SelectItem>
                  <SelectItem value="365">Keep for 1 year</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Disabled Select</Label>
              <Select disabled defaultValue="disabled">
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Disabled" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="disabled">Locked Target</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="InputGroup with Addons"
          description="Composite inputs with icons, prefixes, suffixes, and copy buttons"
          tags={['InputGroup', 'Addon']}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Search Input with Leading Icon</Label>
              <InputGroup>
                <InputGroupAddon align="inline-start">
                  <RiSearchLine className="size-4" />
                </InputGroupAddon>
                <Input
                  className="border-0 shadow-none focus-visible:ring-0"
                  placeholder="Filter jobs or targets..."
                />
                <InputGroupAddon align="inline-end">
                  <kbd className="border bg-muted px-1.5 py-0.5 text-[10px] font-mono">⌘K</kbd>
                </InputGroupAddon>
              </InputGroup>
            </div>

            <div className="space-y-1.5">
              <Label>URL Prefix Input</Label>
              <InputGroup>
                <InputGroupAddon align="inline-start">https://</InputGroupAddon>
                <Input
                  className="border-0 shadow-none focus-visible:ring-0"
                  defaultValue="backup.internal.meeatwork.com"
                />
                <InputGroupAddon align="inline-end">/api</InputGroupAddon>
              </InputGroup>
            </div>

            <div className="space-y-1.5">
              <Label>Token with Copy Action Button</Label>
              <InputGroup>
                <InputGroupAddon align="inline-start">
                  <RiLockPasswordLine className="size-4" />
                </InputGroupAddon>
                <Input
                  className="border-0 shadow-none focus-visible:ring-0 font-mono text-xs"
                  readOnly
                  value="sec_live_98ab7104f2c99a"
                />
                <InputGroupAddon align="inline-end">
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={handleCopySample}
                    className="h-6 px-1.5"
                  >
                    {copiedKey ? (
                      <RiCheckLine className="size-3 text-emerald-500" />
                    ) : (
                      <RiFileCopyLine className="size-3" />
                    )}
                    <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                  </Button>
                </InputGroupAddon>
              </InputGroup>
            </div>

            <div className="space-y-1.5">
              <Label>Storage Path with Folder Icon</Label>
              <InputGroup>
                <InputGroupAddon align="inline-start">
                  <RiFolderLine className="size-4" />
                </InputGroupAddon>
                <Input
                  className="border-0 shadow-none focus-visible:ring-0"
                  defaultValue="/var/backups/meeatwork"
                />
              </InputGroup>
            </div>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Field & FieldWrapper with Errors"
          description="Consistent label, content, and error message binding"
          tags={['FieldWrapper', 'Validation']}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FieldWrapper
              label="App Name"
              htmlFor="field-demo-1"
              errors={
                showValidationErrors
                  ? [{ message: 'App name must be between 3 and 50 characters' }]
                  : undefined
              }
              invalid={showValidationErrors}
            >
              <Input
                id="field-demo-1"
                placeholder="e.g. Postgres Backup Worker"
                defaultValue={showValidationErrors ? 'ab' : 'Postgres Backup Worker'}
              />
            </FieldWrapper>

            <FieldWrapper
              label="Notification Email"
              htmlFor="field-demo-2"
              errors={
                showValidationErrors ? [{ message: 'Invalid email address format' }] : undefined
              }
              invalid={showValidationErrors}
            >
              <Input
                id="field-demo-2"
                placeholder="alerts@company.org"
                defaultValue={showValidationErrors ? 'invalid-email' : 'ops@meeatwork.com'}
              />
            </FieldWrapper>
          </div>
          <div className="mt-3">
            <Button size="xs" variant="outline" onClick={() => setShowValidationErrors((v) => !v)}>
              Toggle Validation Errors: {showValidationErrors ? 'Active' : 'Clear'}
            </Button>
          </div>
        </ComponentShowcase>

        <ComponentShowcase
          title="Domain Components: CronScheduleField, TagInput & EmojiPicker"
          description="High-level specialized domain inputs used in backup and project configuration"
          tags={['CronScheduleField', 'TagInput', 'EmojiPicker']}
        >
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <div className="space-y-2">
                <CronScheduleField
                  label="Backup Cron Schedule"
                  field={{
                    name: 'backupSchedule',
                    state: {
                      value: cronValue,
                      meta: { errors: cronError ? [cronError] : [] },
                    },
                    handleBlur: () => {},
                    handleChange: (val) => {
                      setCronValue(val)
                      setCronError(null)
                    },
                  }}
                />
                <div className="flex items-center gap-2">
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() =>
                      setCronError(cronError ? null : 'Expression contains invalid syntax')
                    }
                  >
                    Toggle Error on Cron
                  </Button>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    Current: {cronValue || 'none'}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 border-t pt-3">
                <Label>TagInput (Chips)</Label>
                <TagInput
                  value={tags}
                  onChange={setTags}
                  placeholder="Add label (press Enter)..."
                />
                <p className="text-[11px] text-muted-foreground">
                  Current tags: {tags.length ? tags.join(', ') : 'None'}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Project / App EmojiPicker</Label>
                <div className="flex items-center gap-3">
                  <EmojiPicker value={selectedEmoji} onChange={setSelectedEmoji} />
                  <div className="text-xs">
                    <span className="font-medium">Selected Emoji:</span>{' '}
                    <span className="text-base">{selectedEmoji}</span>
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Click the emoji button to open curated emoji selection popover
                </p>
              </div>

              <div className="rounded-lg border bg-muted/20 p-4 space-y-2">
                <h5 className="font-heading text-xs font-semibold">
                  FieldGroup & FieldSet Demonstration
                </h5>
                <FieldSet>
                  <FieldLegend>Authentication Options</FieldLegend>
                  <FieldGroup>
                    <Field orientation="horizontal">
                      <FieldLabel htmlFor="opt-tls">Enforce TLS / SSL</FieldLabel>
                      <input id="opt-tls" type="checkbox" defaultChecked className="size-4" />
                    </Field>
                    <Field orientation="horizontal">
                      <FieldLabel htmlFor="opt-comp">Enable Gzip Compression</FieldLabel>
                      <input id="opt-comp" type="checkbox" defaultChecked className="size-4" />
                    </Field>
                  </FieldGroup>
                </FieldSet>
              </div>
            </div>
          </div>
        </ComponentShowcase>
      </div>
    </SectionCard>
  )
}
