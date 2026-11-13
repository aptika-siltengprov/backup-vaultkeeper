import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RiAddLine, RiDeleteBinLine } from '@remixicon/react'

export interface BuilderAssertion {
  type: 'status_code' | 'keyword_present' | 'keyword_absent' | 'regex' | 'header' | 'jsonpath'
  value?: string
  key?: string
  operator?: string
  path?: string
}

interface AssertionBuilderProps {
  assertions: BuilderAssertion[]
  onChange: (assertions: BuilderAssertion[]) => void
}

export function AssertionBuilder({ assertions, onChange }: AssertionBuilderProps) {
  const addAssertion = () => {
    onChange([
      ...assertions,
      {
        type: 'status_code',
        value: '200',
      },
    ])
  }

  const updateAssertion = (index: number, updated: BuilderAssertion) => {
    const next = [...assertions]
    next[index] = updated
    onChange(next)
  }

  const removeAssertion = (index: number) => {
    onChange(assertions.filter((_, i) => i !== index))
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-medium">Assertions</Label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addAssertion}
          className="h-7 text-xs gap-1"
        >
          <RiAddLine className="size-3.5" />
          Add Assertion
        </Button>
      </div>

      {assertions.length === 0 ? (
        <p className="text-xs text-muted-foreground italic">
          No assertions defined. Add one to validate HTTP responses beyond status codes.
        </p>
      ) : (
        <div className="space-y-2.5">
          {assertions.map((assertion, idx) => (
            <div key={idx} className="p-2.5 border rounded bg-muted/20 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-muted-foreground">Assertion {idx + 1}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove Assertion ${idx + 1}`}
                  onClick={() => removeAssertion(idx)}
                  className="h-6 w-6 text-destructive hover:text-destructive"
                >
                  <RiDeleteBinLine className="size-3.5" />
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor={`assertion-type-${idx}`} className="text-[11px]">
                    Type
                  </Label>
                  <select
                    id={`assertion-type-${idx}`}
                    value={assertion.type}
                    onChange={(e) => {
                      const nextType = e.target.value as BuilderAssertion['type']
                      if (nextType === 'header') {
                        updateAssertion(idx, {
                          type: 'header',
                          key: '',
                          value: '',
                          operator: 'equals',
                        })
                      } else if (nextType === 'jsonpath') {
                        updateAssertion(idx, {
                          type: 'jsonpath',
                          path: '$.status',
                          operator: 'eq',
                          value: '',
                        })
                      } else {
                        updateAssertion(idx, { type: nextType, value: '' })
                      }
                    }}
                    className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
                  >
                    <option value="status_code">Status Code</option>
                    <option value="keyword_present">Keyword Present</option>
                    <option value="keyword_absent">Keyword Absent</option>
                    <option value="regex">Regex Match</option>
                    <option value="header">Header Match</option>
                    <option value="jsonpath">JSONPath</option>
                  </select>
                </div>

                {assertion.type === 'header' && (
                  <>
                    <div>
                      <Label htmlFor={`assertion-header-key-${idx}`} className="text-[11px]">
                        Header Name
                      </Label>
                      <Input
                        id={`assertion-header-key-${idx}`}
                        value={assertion.key ?? ''}
                        placeholder="content-type"
                        onChange={(e) =>
                          updateAssertion(idx, { ...assertion, key: e.target.value })
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                    <div>
                      <Label htmlFor={`assertion-header-op-${idx}`} className="text-[11px]">
                        Operator
                      </Label>
                      <select
                        id={`assertion-header-op-${idx}`}
                        value={assertion.operator ?? 'equals'}
                        onChange={(e) =>
                          updateAssertion(idx, { ...assertion, operator: e.target.value })
                        }
                        className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
                      >
                        <option value="equals">Equals</option>
                        <option value="contains">Contains</option>
                      </select>
                    </div>
                    <div>
                      <Label htmlFor={`assertion-header-val-${idx}`} className="text-[11px]">
                        Expected Value
                      </Label>
                      <Input
                        id={`assertion-header-val-${idx}`}
                        value={assertion.value ?? ''}
                        placeholder="application/json"
                        onChange={(e) =>
                          updateAssertion(idx, { ...assertion, value: e.target.value })
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                  </>
                )}

                {assertion.type === 'jsonpath' && (
                  <>
                    <div>
                      <Label htmlFor={`assertion-jsonpath-${idx}`} className="text-[11px]">
                        JSONPath
                      </Label>
                      <Input
                        id={`assertion-jsonpath-${idx}`}
                        value={assertion.path ?? ''}
                        placeholder="$.data.status"
                        onChange={(e) =>
                          updateAssertion(idx, { ...assertion, path: e.target.value })
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                    <div>
                      <Label htmlFor={`assertion-jsonpath-op-${idx}`} className="text-[11px]">
                        Operator
                      </Label>
                      <select
                        id={`assertion-jsonpath-op-${idx}`}
                        value={assertion.operator ?? 'eq'}
                        onChange={(e) =>
                          updateAssertion(idx, { ...assertion, operator: e.target.value })
                        }
                        className="flex h-8 w-full rounded border border-input bg-background px-2 py-1 text-xs"
                      >
                        <option value="eq">Equals (==)</option>
                        <option value="neq">Not Equals (!=)</option>
                        <option value="contains">Contains</option>
                        <option value="gt">Greater Than (&gt;)</option>
                        <option value="lt">Less Than (&lt;)</option>
                        <option value="exists">Exists</option>
                      </select>
                    </div>
                    {assertion.operator !== 'exists' && (
                      <div>
                        <Label htmlFor={`assertion-jsonpath-val-${idx}`} className="text-[11px]">
                          Expected Value
                        </Label>
                        <Input
                          id={`assertion-jsonpath-val-${idx}`}
                          value={assertion.value ?? ''}
                          placeholder="ok"
                          onChange={(e) =>
                            updateAssertion(idx, { ...assertion, value: e.target.value })
                          }
                          className="h-8 text-xs"
                        />
                      </div>
                    )}
                  </>
                )}

                {assertion.type !== 'header' && assertion.type !== 'jsonpath' && (
                  <div>
                    <Label htmlFor={`assertion-val-${idx}`} className="text-[11px]">
                      {assertion.type === 'status_code'
                        ? 'Expected Code / Range'
                        : assertion.type === 'regex'
                          ? 'Regex Pattern'
                          : 'Keyword Substring'}
                    </Label>
                    <Input
                      id={`assertion-val-${idx}`}
                      value={assertion.value ?? ''}
                      placeholder={
                        assertion.type === 'status_code'
                          ? '200 or 200-299'
                          : assertion.type === 'regex'
                            ? '"status":\\s*"ok"'
                            : 'success'
                      }
                      onChange={(e) =>
                        updateAssertion(idx, { ...assertion, value: e.target.value })
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
