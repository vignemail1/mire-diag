'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(new URL('../assets/js/commands.js', `file://${__filename}`), 'utf8');
const context = vm.createContext({ navigator: {}, window: {}, document: {} });
vm.runInContext(source, context);

function service(host, port, service, os, client) {
    return context.getServiceCmd(host, port, service, os, client);
}

test('Windows TCP tests use PortQry with TCP protocol', () => {
    const result = service('example.com', '8443', 'tcp', 'windows', 'generic');
    assert.equal(result.main, 'PortQry.exe -n example.com -p tcp -e 8443');
    assert.match(result.hint, /installé séparément/);
    assert.equal(result.shell, 'PowerShell');
});

test('Windows ping and traceroute use native command-line options', () => {
    assert.equal(context.getPingCmd('example.com', 'windows', false), 'ping -n 4 example.com');
    assert.equal(context.getPingCmd('example.com', 'windows', true), 'ping -6 -n 4 example.com');
    assert.equal(context.getTraceCmd('example.com', 'windows', false).main, 'tracert -d example.com');
    assert.equal(context.getTraceCmd('example.com', 'windows', true).main, 'tracert -6 -d example.com');
});

test('Windows HTTP tests use curl.exe and HTTPS port by default', () => {
    const result = service('example.com', '', 'web-https', 'windows', 'browser');
    assert.match(result.main, /PortQry\.exe -n example\.com -p tcp -e 443/);
    assert.match(result.extra, /^curl\.exe -v .*https:\/\/example\.com\//);
});

test('Windows SSH verbose test includes OpenSSH port syntax', () => {
    const result = service('example.com', '2222', 'ssh', 'windows', 'openssh');
    assert.equal(result.extra, 'ssh -vvv -p 2222 example.com');
});

test('Windows UDP tests use PortQry and explain inconclusive states', () => {
    const result = service('example.com', '5353', 'udp', 'windows', 'generic');
    assert.equal(result.main, 'PortQry.exe -n example.com -p udp -e 5353');
    assert.match(result.hint, /LISTENING OR FILTERED/);
});

test('Windows HTTPS PortQry command and curl use the custom port consistently', () => {
    const result = service('example.com', '8443', 'web-https', 'windows', 'browser');
    assert.equal(result.main, 'PortQry.exe -n example.com -p tcp -e 8443');
    assert.match(result.extra, /https:\/\/example\.com:8443\//);
});

test('DNS command for an IP address explains that DNS is unnecessary', () => {
    assert.match(context.getDNSCmd('192.0.2.5', 'windows', 'A'), /aucune résolution DNS nécessaire/);
});

test('IPv6 addresses are bracketed when used in generated URLs', () => {
    const result = service('2001:db8::1', '', 'web-https', 'windows', 'browser');
    assert.match(result.extra, /https:\/\/\[2001:db8::1\]\//);
});
