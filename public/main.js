'use strict';{
    const { h, t, React, onEvent, toast } = HFS
    const { useState, useRef, useEffect } = React
    const config = HFS.getPluginConfig() || {}
    const API = (HFS.prefixUrl || '') + '/~/api/_'

    // inline SVG: no dependency on a font that may lack the power glyph
    const powerIcon = () => h('svg', {
        viewBox: '0 0 24 24', width: '1.05em', height: '1.05em',
        fill: 'none', stroke: 'currentColor', strokeWidth: 2,
        strokeLinecap: 'round', 'aria-hidden': true,
    },
        h('path', { d: 'M12 3v9' }),
        h('path', { d: 'M6.3 6.3a8 8 0 1 0 11.4 0' }))

    async function callPower(action) {
        const res = await fetch(API + 'powerctl_' + action, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                'content-type': 'application/json',
                'x-hfs-anti-csrf': '1',
            },
            body: JSON.stringify({ delay: config.delay }),
        })
        const text = await res.text()
        let data
        try { data = JSON.parse(text) } catch {}
        if (!res.ok && !data) throw new Error(text || String(res.status))
        return data
    }

    function PowerButton() {
        // same gate as HFS "Admin-panel": hidden unless admin
        if (!HFS.state?.adminUrl) return null

        const [scheduled, setScheduled] = useState(false)
        const [busy, setBusy] = useState(false)
        const mounted = useRef(true)

        // recover toggle state from the plugin process after reload / reopening Options
        useEffect(() => {
            mounted.current = true
            callPower('status').then(res => {
                if (mounted.current && res?.ok && typeof res.scheduled === 'boolean')
                    setScheduled(res.scheduled)
            }).catch(() => {})
            return () => { mounted.current = false }
        }, [])

        async function act() {
            const action = scheduled ? 'cancel' : 'shutdown'
            setBusy(true)
            try {
                const res = await callPower(action)
                if (res?.ok) {
                    if (mounted.current) setScheduled(action === 'shutdown')
                    const msg = action === 'shutdown'
                        ? `${t('powerctl_ok_shutdown', '已安排关机')} · ${config.delay}s`
                        : t('powerctl_ok_cancel', '已撤销关机')
                    toast(msg, 'success')
                }
                else
                    toast(t('powerctl_' + (res?.code || 'request_failed'), res?.message || t('powerctl_request_failed', '请求失败')), 'error')
            }
            catch (e) {
                toast(t('powerctl_request_failed', '请求失败') + ': ' + (e?.message || e), 'error')
            }
            finally {
                if (mounted.current) setBusy(false)
            }
        }

        const label = scheduled
            ? t('Cancel shutdown', '撤销关机')
            : t('Shutdown', '关闭电源')
        return h('button', {
            type: 'button',
            id: 'powerctl-option',
            className: 'hfs-power-option' + (scheduled ? ' is-scheduled' : '') + (busy ? ' is-busy' : ''),
            disabled: busy,
            onClick: act,
            title: scheduled
                ? t('powerctl_cancel_hint', '点击撤销已排定的关机')
                : `${t('powerctl_shutdown_hint', '点击延时关机')} · ${config.delay}s`,
            'aria-label': label,
        },
            h('span', { className: 'hfs-power-option-icon' }, powerIcon()),
            h('span', { className: 'label' }, label))
    }

    // beforeOptions sits right above HFS admin-link; CSS order moves us just below it
    onEvent('beforeOptions', () => config.enabled ? h(PowerButton) : null)
}
