/**
 * commands.js
 * Dictionnaire des commandes de diagnostic par OS et par service.
 */
'use strict';

async function getClients(service, os) {
    const clients = {
        ssh: {
            windows: [
                { value: 'openssh', label: 'OpenSSH (PowerShell/CMD)' },
                { value: 'wsl', label: 'SSH via WSL' },
                { value: 'mobaxterm', label: 'MobaXterm' }
            ],
            macos: [{ value: 'openssh', label: 'SSH (Terminal)' }],
            linux: [{ value: 'openssh', label: 'SSH (Terminal)' }]
        },
        vnc: {
            windows: [
                { value: 'turbovnc', label: 'TurboVNC' },
                { value: 'tigervnc', label: 'TigerVNC / autre client VNC' }
            ],
            macos: [
                { value: 'turbovnc', label: 'TurboVNC' },
                { value: 'tigervnc', label: 'TigerVNC / autre client VNC' }
            ],
            linux: [
                { value: 'turbovnc', label: 'TurboVNC' },
                { value: 'tigervnc', label: 'TigerVNC / autre client VNC' }
            ]
        },
        web: {
            windows: [{ value: 'browser', label: 'Navigateur Web' }],
            macos: [{ value: 'browser', label: 'Navigateur Web' }],
            linux: [{ value: 'browser', label: 'Navigateur Web' }]
        },
        'web-https': {
            windows: [{ value: 'browser', label: 'Navigateur Web' }],
            macos: [{ value: 'browser', label: 'Navigateur Web' }],
            linux: [{ value: 'browser', label: 'Navigateur Web' }]
        },
        tcp: {
            windows: [{ value: 'generic', label: 'Client TCP générique' }],
            macos: [{ value: 'generic', label: 'Client TCP générique' }],
            linux: [{ value: 'generic', label: 'Client TCP générique' }]
        },
        udp: {
            windows: [{ value: 'generic', label: 'Client UDP générique' }],
            macos: [{ value: 'generic', label: 'Client UDP générique' }],
            linux: [{ value: 'generic', label: 'Client UDP générique' }]
        }
    };

    return clients[service]?.[os] || [];
}

function getDNSCmd(fqdn, os, type) {
    if (isIPAddress(fqdn)) return 'La cible est une adresse IP : aucune résolution DNS nécessaire.';
    const isAAAA = type === 'AAAA';
    if (os === 'windows') return 'nslookup -type=' + (isAAAA ? 'AAAA' : 'A') + ' ' + fqdn;
    const record = isAAAA ? 'AAAA' : 'A';
    return 'dig ' + record + ' ' + fqdn + '\nhost -t ' + record + ' ' + fqdn + '\nnslookup -type=' + record + ' ' + fqdn;
}

function isIPAddress(value) {
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(value)) {
        return value.split('.').every(part => Number(part) <= 255);
    }
    if (!value.includes(':') || !/^[0-9a-fA-F:]+$/.test(value)) return false;
    const halves = value.split('::');
    if (halves.length > 2) return false;
    const groups = value.split(':').filter(Boolean);
    return groups.every(group => group.length <= 4) &&
        (halves.length === 2 ? groups.length < 8 : groups.length === 8);
}

function getPingCmd(fqdn, os, ipv6) {
    if (os === 'windows') return 'ping ' + (ipv6 ? '-6 ' : '') + '-n 4 ' + fqdn;
    if (ipv6 && os === 'macos') return 'ping6 -c 4 ' + fqdn;
    return 'ping ' + (ipv6 ? '-6 ' : '') + '-c 4 ' + fqdn;
}

function getTraceCmd(fqdn, os, ipv6) {
    if (os === 'windows') return { main: 'tracert ' + (ipv6 ? '-6 ' : '') + '-d ' + fqdn, hint: null };
    if (os === 'macos') {
        return ipv6
            ? { main: 'traceroute6 ' + fqdn, hint: 'mtr -6 -rw -z -b ' + fqdn }
            : { main: 'traceroute ' + fqdn, hint: 'mtr -rw -z -b ' + fqdn };
    }
    return ipv6
        ? { main: 'mtr -6 -rw -z -b ' + fqdn, hint: 'traceroute -6 ' + fqdn }
        : { main: 'mtr -rw -z -b ' + fqdn, hint: 'traceroute ' + fqdn };
}

/**
 * Génère les tests de service.
 * Sous Windows, PortQry v2 est utilisé pour les tests TCP et UDP (à installer séparément).
 * L'état UDP peut rester indéterminé si le service ne répond pas à la requête.
 */
function getServiceCmd(fqdn, port, service, os, client) {
    const defaultPorts = { ssh: '22', vnc: '5901', web: '80', 'web-https': '443', tcp: '80' };
    const p = port || defaultPorts[service] || '';
    const commands = { main: '', extra: null, extraHint: null, hint: null, shell: os === 'windows' ? 'PowerShell' : 'Terminal' };
    const urlHost = fqdn.includes(':') ? '[' + fqdn + ']' : fqdn;

    if (os === 'windows') {
        const protocol = service === 'udp' ? 'udp' : 'tcp';
        commands.main = 'PortQry.exe -n ' + fqdn + ' -p ' + protocol + ' -e ' + p;
        commands.hint = 'PortQry v2 doit être installé séparément (outil Microsoft) et accessible dans le PATH. Sinon, placez-vous dans son dossier et lancez .\\PortQry.exe. Pour UDP, « LISTENING OR FILTERED » signifie qu’aucune réponse n’a permis de trancher ; ce n’est pas une preuve que le port est ouvert.';
    } else if (service === 'udp') {
        commands.main = 'printf \'\\0\' | nc -u -w 2 ' + fqdn + ' ' + p;
        commands.hint = 'Ce test envoie un datagramme sans garantir sa réception. UDP ne permet pas de confirmer génériquement qu’un port est ouvert : il faut un payload et une réponse propres au protocole testé.';
    } else {
        commands.main = 'nc -z -v -w 5 ' + fqdn + ' ' + p;
    }

    if (service === 'ssh' && client === 'openssh') {
        commands.extra = 'ssh -vvv ' + (port ? '-p ' + port + ' ' : '') + fqdn;
    } else if (service === 'web' || service === 'web-https') {
        const scheme = service === 'web-https' ? 'https' : 'http';
        const defaultWebPort = service === 'web-https' ? '443' : '80';
        const urlPort = p === defaultWebPort ? '' : ':' + p;
        commands.extra = (os === 'windows' ? 'curl.exe' : 'curl') + ' -v --connect-timeout 10 ' + scheme + '://' + urlHost + urlPort + '/';
        if (service === 'web-https' && os === 'windows') {
            commands.extraHint = 'curl.exe est inclus dans Windows 10/11 récents. La sortie -v indique notamment les erreurs de négociation TLS et de validation du certificat.';
        } else if (service === 'web-https') {
            commands.extraHint = 'La sortie détaillée indique les erreurs de négociation TLS et de validation du certificat.';
        }
    }

    return commands;
}

/** Copie du texte avec l'API moderne et repli pour les anciens navigateurs. */
async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (_) {
            // Utilise le repli ci-dessous.
        }
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
}
