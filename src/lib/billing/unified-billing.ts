import type { BillingMode, Package, Payment } from '@/lib/supabase/types'

export type BillingTimelinePackage = Package & {
  patient: { id: string; name: string } | null
}

export type BillingTimelinePayment = Payment & {
  patient: { id: string; name: string } | null
  package: { id: string; name: string } | null
}

export type BillingTimelineItem =
  | {
      id: string
      type: 'package_created'
      sortDate: string
      patientName: string
      packageName: string
      totalSessions: number
      usedSessions: number
      totalAmount: number
      paidAmount: number
      status: Package['status']
    }
  | {
      id: string
      type: 'payment_recorded'
      sortDate: string
      patientName: string
      amount: number
      paymentMethod: string
      notes: string | null
      packageName: string | null
      linkedSessionCount: number
      fundingScope: 'ordinary' | 'package'
      status: 'posted' | 'voided'
    }

export function getBillingModeLabel(mode: BillingMode) {
  switch (mode) {
    case 'payment_only':
      return 'Only payment'
    case 'package_with_payment':
      return 'Package + payment'
  }
}

// The ledger stores the scope as 'ordinary'; clinic staff read it as "Regular".
export function getFundingScopeLabel(scope: 'ordinary' | 'package') {
  return scope === 'package' ? 'Package' : 'Regular'
}

export function buildBillingTimelineItems({
  packages,
  payments,
  linkedSessionCounts,
}: {
  packages: BillingTimelinePackage[]
  payments: BillingTimelinePayment[]
  linkedSessionCounts: Record<string, number>
}) {
  const packageItems: BillingTimelineItem[] = packages.map((pkg) => ({
    id: pkg.id,
    type: 'package_created',
    sortDate: pkg.created_at,
    patientName: pkg.patient?.name ?? 'Unknown patient',
    packageName: pkg.name,
    totalSessions: pkg.total_sessions,
    usedSessions: pkg.used_sessions,
    totalAmount: Number(pkg.total_amount),
    paidAmount: Number(pkg.paid_amount),
    status: pkg.status,
  }))

  const paymentItems: BillingTimelineItem[] = payments.map((payment) => ({
    id: payment.id,
    type: 'payment_recorded',
    sortDate: payment.date,
    patientName: payment.patient?.name ?? 'Unknown patient',
    amount: Number(payment.amount),
    paymentMethod: payment.payment_method,
    notes: payment.notes,
    packageName: payment.package?.name ?? null,
    linkedSessionCount: linkedSessionCounts[payment.id] ?? 0,
    fundingScope: payment.funding_scope ?? (payment.package_id ? 'package' : 'ordinary'),
    status: payment.status ?? 'posted',
  }))

  // Newest first; entries on the same date read alphabetically by patient, so a day with several
  // receipts doesn't come out in whatever order the database returned them.
  return [...packageItems, ...paymentItems].sort((left, right) =>
    right.sortDate.localeCompare(left.sortDate) || compareNames(left.patientName, right.patientName),
  )
}

function compareNames(left: string, right: string) {
  return left.localeCompare(right, 'en', { sensitivity: 'base' })
}

/** A package marked completed whose sessions aren't all availed is still running, so show it as active. */
export function getPackageDisplayStatus(status: Package['status'], availedSessions: number, totalSessions: number): Package['status'] {
  return status === 'completed' && availedSessions !== totalSessions ? 'active' : status
}

/**
 * Order for the Packages tab: active packages first, oldest first (the longest-running ones are the
 * ones staff look for), then every other package newest first. Ties read alphabetically.
 */
export function orderPackageItemsForList<Item extends { sortDate: string; patientName: string }>(
  items: readonly Item[],
  isActive: (item: Item) => boolean,
): Item[] {
  const active = items.filter(isActive).sort((left, right) =>
    left.sortDate.localeCompare(right.sortDate) || compareNames(left.patientName, right.patientName),
  )
  const rest = items.filter((item) => !isActive(item)).sort((left, right) =>
    right.sortDate.localeCompare(left.sortDate) || compareNames(left.patientName, right.patientName),
  )
  return [...active, ...rest]
}
