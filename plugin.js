exports.version = 2
exports.description = "Browser power control in the Options panel: delayed shutdown and cancel. Visible to admins only."
exports.apiRequired = 13.72
exports.versionRequired = "3.4.0"
exports.frontend_js = 'main.js'
exports.frontend_css = 'style.css'
exports.configDialog = { maxWidth: 'sm' }

exports.config = {
    enabled: {
        type: 'boolean',
        defaultValue: false,
        frontend: true,
        label: "Enable power control",
        helperText: "Off by default. Adds a shutdown button to the Options panel.",
    },
    delay: {
        type: 'number',
        defaultValue: 60,
        frontend: true,
        min: 0,
        max: 3600,
        unit: 'seconds',
        label: "Countdown",
        helperText: "Delay before shutdown. Cancel works during this window.",
    },
}

const MAX_DELAY = 3600

exports.init = api => {
    const { execFile } = api.require('child_process')
    const path = api.require('path')
    const fs = api.require('fs')

    // kept in the plugin process, so the UI recovers its toggle after a page reload
    let scheduled = false

    function who(ctx) {
        let name = ''
        try {
            if (typeof api.getCurrentUsername === 'function')
                name = api.getCurrentUsername(ctx) || ''
        } catch {}
        return name || ctx?.state?.account?.username || ''
    }

    function isAdmin(ctx) {
        if (ctx?.state?.account?.admin) return true
        if (typeof api.ctxBelongsTo === 'function') {
            try { return !!api.ctxBelongsTo(ctx, ['admin']) } catch {}
        }
        return false
    }

    function delayValue(v) {
        const n = Number(v)
        if (!Number.isFinite(n)) return Number(api.getConfig('delay')) || 60
        return Math.min(MAX_DELAY, Math.max(0, Math.round(n)))
    }

    function command(action, delay) {
        if (process.platform === 'win32') {
            const root = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows'
            const local = path.join(root, 'System32', 'shutdown.exe')
            const exe = fs.existsSync(local) ? local : 'shutdown.exe'
            if (action === 'cancel') return { exe, args: ['/a'], label: 'Cancel' }
            return {
                exe,
                args: ['/s', '/t', String(delay), '/c', 'HFS power control'],
                label: 'Shutdown',
            }
        }
        // Linux/macOS use the standard shutdown(8). It normally requires root
        // (configure sudoers or polkit for the HFS service account).
        if (action === 'cancel') {
            return process.platform === 'darwin'
                ? { exe: 'killall', args: ['shutdown'], label: 'Cancel' }
                : { exe: 'shutdown', args: ['-c'], label: 'Cancel' }
        }
        const minutes = Math.max(1, Math.ceil(delay / 60))
        return {
            exe: 'shutdown',
            args: ['-h', `+${minutes}`, 'HFS power control'],
            label: 'Shutdown',
        }
    }

    function run(exe, args, label, username) {
        return new Promise(resolve => {
            execFile(exe, args, { windowsHide: true, timeout: 10000 }, (err, stdout, stderr) => {
                const detail = String(stderr || stdout || '').trim().slice(0, 300)
                if (err) {
                    const message = detail || err.message
                    api.log(`power-control: ${label} failed by ${username || 'unknown'}: ${message}`)
                    return resolve({ ok: false, code: 'exec_failed', message })
                }
                api.log(`power-control: ${label} by ${username || 'unknown'} [${args.join(' ')}]`)
                resolve({ ok: true, code: 'ok_' + label.toLowerCase() })
            })
        })
    }

    async function perform(action, params, ctx) {
        const user = who(ctx)
        if (!api.getConfig('enabled')) {
            api.log(`power-control: denied ${action} from ${user || 'unknown'} (disabled)`)
            return { ok: false, code: 'disabled' }
        }
        if (!isAdmin(ctx)) {
            api.log(`power-control: denied ${action} from ${user || 'unknown'} (admin_required)`)
            return { ok: false, code: 'admin_required' }
        }
        const delay = action === 'cancel' ? 0 : delayValue(params?.delay)
        const { exe, args, label } = command(action, delay)
        const res = await run(exe, args, label, user)
        if (res.ok) scheduled = action === 'shutdown'
        return res
    }

    function status(ctx) {
        if (!api.getConfig('enabled')) return { ok: false, code: 'disabled' }
        if (!isAdmin(ctx)) return { ok: false, code: 'admin_required' }
        return { ok: true, scheduled }
    }

    return {
        customRest: {
            powerctl_status: (params, ctx) => status(ctx),
            powerctl_shutdown: (params, ctx) => perform('shutdown', params, ctx),
            powerctl_cancel: (params, ctx) => perform('cancel', params, ctx),
        },
    }
}
