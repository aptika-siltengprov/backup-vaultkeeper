import { Fragment, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { StatusBadge } from '@/components/shared/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { EmptyState } from '@/components/shared/placeholder-states'
import { HealthBadge } from '@/components/shared/health-badge'
import { formatDate } from '@/lib/date'
import { formatLatency } from '@/lib/formatters'
import { RiArrowDownSLine, RiArrowRightSLine, RiCheckLine, RiCloseLine } from '@remixicon/react'
import type { CheckResult } from '../../types/index.js'

export interface MonitorChecksTableProps {
  rawChecks: CheckResult[]
}

export function MonitorChecksTable({ rawChecks }: MonitorChecksTableProps) {
  const [expandedCheckId, setExpandedCheckId] = useState<number | null>(null)

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold">Recent Check Cycles</CardTitle>
        <CardDescription className="text-xs">
          Individual check cycle executions and assertion evaluation outcomes
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {rawChecks.length === 0 ? (
          <EmptyState message="No check cycles recorded yet." className="p-6" />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead className="w-8"></TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Status Code</TableHead>
                  <TableHead>Total Latency</TableHead>
                  <TableHead>Diagnostics / Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rawChecks.map((check) => {
                  const isExpanded = expandedCheckId === check.id
                  const assertions = check.assertionsResult || []

                  return (
                    <Fragment key={check.id}>
                      <TableRow className="text-xs hover:bg-muted/40 transition-colors">
                        <TableCell className="p-2 text-center">
                          {assertions.length > 0 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="size-6 p-0"
                              onClick={() => setExpandedCheckId(isExpanded ? null : check.id)}
                              aria-label={isExpanded ? 'Collapse assertions' : 'Expand assertions'}
                            >
                              {isExpanded ? (
                                <RiArrowDownSLine className="size-4" />
                              ) : (
                                <RiArrowRightSLine className="size-4" />
                              )}
                            </Button>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-muted-foreground whitespace-nowrap">
                          {formatDate(check.checkedAt)}
                        </TableCell>
                        <TableCell>
                          <HealthBadge state={check.state} />
                        </TableCell>
                        <TableCell className="font-mono font-medium">
                          {check.statusCode ?? '—'}
                        </TableCell>
                        <TableCell className="font-mono font-medium">
                          {formatLatency(check.responseTimeMs)}
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-muted-foreground">
                          {check.errorMessage ? (
                            <span className="text-red-500 font-medium">{check.errorMessage}</span>
                          ) : assertions.length > 0 ? (
                            <span className="text-xs text-muted-foreground">
                              {assertions.filter((a: { passed: boolean }) => a.passed).length}/
                              {assertions.length} assertions passed
                            </span>
                          ) : (
                            'OK'
                          )}
                        </TableCell>
                      </TableRow>

                      {isExpanded && assertions.length > 0 && (
                        <TableRow className="bg-muted/20">
                          <TableCell colSpan={6} className="py-2.5 px-6">
                            <div className="space-y-2">
                              <div className="text-xs font-semibold text-muted-foreground">
                                Evaluated Assertions ({assertions.length}):
                              </div>
                              <div className="divide-y divide-border/40 rounded-md border bg-card text-xs">
                                {assertions.map(
                                  (
                                    a: { passed: boolean; type?: string; message?: string },
                                    idx: number,
                                  ) => (
                                    <div
                                      key={idx}
                                      className="flex items-center justify-between p-2"
                                    >
                                      <div className="flex items-center gap-2">
                                        {a.passed ? (
                                          <RiCheckLine className="size-4 text-emerald-500" />
                                        ) : (
                                          <RiCloseLine className="size-4 text-red-500" />
                                        )}
                                        <Badge variant="outline" className="text-xs font-mono">
                                          {a.type}
                                        </Badge>
                                        <span className="text-xs text-foreground font-medium">
                                          {a.message ||
                                            (a.passed ? 'Assertion passed' : 'Assertion failed')}
                                        </span>
                                      </div>
                                      <StatusBadge
                                        status={a.passed ? 'success' : 'destructive'}
                                        size="sm"
                                      >
                                        {a.passed ? 'PASSED' : 'FAILED'}
                                      </StatusBadge>
                                    </div>
                                  ),
                                )}
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
