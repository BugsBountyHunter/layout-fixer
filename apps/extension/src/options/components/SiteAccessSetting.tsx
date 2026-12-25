import { SwitchRow } from '@layout-fixer/ui/SwitchRow'
import { useState } from 'react'
import { releaseSiteAccess, requestSiteAccess, useSiteAccess } from '../../ui/siteAccess'

interface Props {
  readonly label: string
  readonly deniedMessage: string
  readonly enabled: boolean
  /** Another feature that is on needs the same access, so turning this one off must not give it back. */
  readonly accessShared: boolean
  readonly onChange: (enabled: boolean) => Promise<void>
}

/** A switch for a feature that runs on every page, which needs optional access to all sites. */
export function SiteAccessSetting({ label, deniedMessage, enabled, accessShared, onChange }: Props) {
  const granted = useSiteAccess()
  const [denied, setDenied] = useState(false)
  /** Shown while the permission prompt and save are in flight, so the switch responds at once. */
  const [pending, setPending] = useState<boolean | null>(null)

  function toggle(on: boolean) {
    setDenied(false)
    setPending(on)
    if (!on) {
      void onChange(false)
        .then(() => (accessShared ? undefined : releaseSiteAccess()))
        .finally(() => setPending(null))
      return
    }
    void requestSiteAccess()
      .then(async (allowed) => {
        if (allowed) await onChange(true)
        else setDenied(true)
      })
      .finally(() => setPending(null))
  }

  return (
    <>
      <SwitchRow label={label} checked={pending ?? (enabled && granted)} onChange={toggle} />
      {denied && (
        <p className="row notice" role="alert">
          {deniedMessage}
        </p>
      )}
    </>
  )
}
