/**
 * wizard.js
 * Logique du wizard de diagnostic multi-étapes.
 */
'use strict';

(function () {
    const state = {
        currentStep: 0,
        totalSteps: 6,
        service: null,
        os: null,
        client: null,
        fqdn: '',
        port: '',
        proxy: null,
        proxyDetail: '',
        errorMsg: ''
    };

    const STEP_COUNT = 6;

    function $(id) { return document.getElementById(id); }
    function setText(id, txt) { const el = $(id); if (el) el.textContent = txt; }

    function isValidTarget(value) {
        if (value.length > 253 || /[\s/\\;'"`$|&<>()[\]{}]/.test(value)) return false;
        if (/^(\d{1,3}\.){3}\d{1,3}$/.test(value)) {
            return value.split('.').every(part => Number(part) <= 255);
        }
        if (value.includes(':')) {
            const halves = value.split('::');
            if (halves.length > 2 || !/^[0-9a-fA-F:]+$/.test(value)) return false;
            const groups = value.split(':').filter(Boolean);
            return groups.every(group => group.length <= 4) &&
                (halves.length === 2 ? groups.length < 8 : groups.length === 8);
        }
        return /^(?=.{1,253}$)([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)(\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.?$/.test(value);
    }

    /**
     * Change d'étape dans le wizard.
     */
    window.wizard = {
        goStep: function (n) {
            if (n < 0 || n >= STEP_COUNT) return;

            // Validation simple étape 1
            if (state.currentStep === 0 && n > 0) {
                if (!state.service) { alert('Veuillez choisir un type de service.'); return; }
                if (!state.os) { alert('Veuillez choisir votre système.'); return; }
                if (!$('fqdn').value.trim()) { alert('Veuillez entrer l\'adresse du service.'); return; }
                const target = $('fqdn').value.trim();
                if (!isValidTarget(target)) {
                    alert('Entrez un nom d’hôte valide ou une adresse IPv4/IPv6, sans URL ni chemin.'); return;
                }
                const port = $('port').value.trim();
                if (port && (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535)) {
                    alert('Le port doit être un nombre compris entre 1 et 65535.'); return;
                }
                if (state.service === 'udp' && !port) {
                    alert('Pour un test UDP, veuillez préciser le port du service.'); return;
                }
            }

            // Mise à jour de l'état avant de changer
            this.saveCurrentStep();

            // Masquer étape actuelle, afficher nouvelle
            $(`step-${state.currentStep}`).classList.remove('active');
            $(`step-${n}`).classList.add('active');
            state.currentStep = n;

            // Barre de progression
            $('progress-bar').style.width = `${(n / (STEP_COUNT - 1)) * 100}%`;

            // Actions spécifiques
            if (n > 0) this.updateCommands();
            if (n === 5) window.generateReport();

            // Scroll top
            window.scrollTo(0, 0);
        },

        saveCurrentStep: function () {
            if (state.currentStep === 0) {
                state.fqdn = $('fqdn').value.trim();
                state.port = $('port').value.trim();
                state.proxyDetail = $('proxy-detail').value.trim();
                state.errorMsg = $('error-msg').value.trim();
            }
        },

        updateCommands: function () {
            const f = state.fqdn;
            const os = state.os;
            const s = state.service;
            const c = state.client;
            const p = state.port;

            // DNS
            setText('cmd-dns', getDNSCmd(f, os, 'A'));
            setText('cmd-dns6', getDNSCmd(f, os, 'AAAA'));

            // Ping
            setText('cmd-ping', getPingCmd(f, os, false));
            setText('cmd-ping6', getPingCmd(f, os, true));

            // Trace - Correction: utiliser .main et .hint
            const trace = getTraceCmd(f, os, false);
            setText('cmd-trace', trace.main);
            const traceHint = $('cmd-trace-hint');
            if (trace.hint) {
                traceHint.textContent = 'Commande alternative: ' + trace.hint;
                traceHint.style.display = 'block';
            } else {
                traceHint.style.display = 'none';
            }

            const trace6 = getTraceCmd(f, os, true);
            setText('cmd-trace6', trace6.main);
            const trace6Hint = $('cmd-trace6-hint');
            if (trace6.hint) {
                trace6Hint.textContent = 'Commande alternative: ' + trace6.hint;
                trace6Hint.style.display = 'block';
            } else {
                trace6Hint.style.display = 'none';
            }

            // Service - Correction: utiliser .main, .extra, .extraHint
            const svc = getServiceCmd(f, p, s, os, c);
            setText('cmd-svc', svc.main);
            setText('cmd-svc-shell', svc.shell);
            
            if (svc.extra) {
                setText('cmd-svc-extra', svc.extra);
                $('extra-test-block').style.display = 'block';
                $('res-svc-extra').style.display = 'block';
                
                // Afficher le hint si présent
                const svcExtraHint = $('cmd-svc-extra-hint');
                if (svc.extraHint) {
                    svcExtraHint.textContent = svc.extraHint;
                    svcExtraHint.style.display = 'block';
                } else {
                    svcExtraHint.style.display = 'none';
                }
            } else {
                $('extra-test-block').style.display = 'none';
                $('res-svc-extra').style.display = 'none';
            }

            // Les tests IPv6 sont indépendants de la détection de l'IP publique.
            document.querySelectorAll('.ipv6-only').forEach(el => {
                el.style.display = 'block';
            });

            const serviceHint = $('cmd-svc-hint');
            serviceHint.textContent = svc.hint || '';
            serviceHint.style.display = svc.hint ? 'block' : 'none';
        },

        restart: function () {
            if (!confirm('Recommencer le diagnostic ? Toutes les données saisies seront perdues.')) return;
            location.reload();
        }
    };

    /**
     * Gestion des clics sur les boutons de choix.
     */
    document.addEventListener('click', function (e) {
        if (e.target.classList.contains('choice-btn')) {
            const group = e.target.parentElement.id;
            const val = e.target.getAttribute('data-value');

            // Sélection visuelle
            e.target.parentElement.querySelectorAll('.choice-btn').forEach(btn => btn.classList.remove('selected'));
            e.target.classList.add('selected');

            // Mise à jour état
            if (group === 'grp-service') {
                state.service = val;
                this.updateClientChoices();
                // Aide VNC
                $('vnc-help').style.display = val === 'vnc' ? 'block' : 'none';
            } else if (group === 'grp-os') {
                state.os = val;
                this.updateClientChoices();
            } else if (group === 'grp-client') {
                state.client = val;
            } else if (group === 'grp-proxy') {
                state.proxy = val;
            }
        }
    }.bind(window.wizard));

    /**
     * Met à jour les boutons de choix du client.
     */
    window.wizard.updateClientChoices = function () {
        if (!state.service || !state.os) return;

        const clients = getClients(state.service, state.os);
        const container = $('grp-client');
        container.innerHTML = '';

        if (clients.length > 0) {
            $('client-group').style.display = 'block';
            clients.forEach((c, idx) => {
                const btn = document.createElement('button');
                btn.className = 'choice-btn' + (idx === 0 ? ' selected' : '');
                btn.setAttribute('data-value', c.value);
                btn.textContent = c.label;
                container.appendChild(btn);
                if (idx === 0) state.client = c.value;
            });
        } else {
            $('client-group').style.display = 'none';
            state.client = null;
        }
    };

    /**
     * Fonction globale de copie.
     */
    window.copyCmd = async function (codeId, feedbackId) {
        const text = $(codeId).textContent;
        const copied = await copyToClipboard(text);
        const feedback = $(feedbackId);
        if (feedback) {
            feedback.textContent = copied ? 'Copié !' : 'Copie impossible';
            feedback.classList.add('show');
            setTimeout(() => feedback.classList.remove('show'), 2000);
        }
    };

})();
