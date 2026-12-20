import type { NetworkInterfaceInfo } from 'node:os';
import { expect, test } from 'vitest';
import { defaultLinks, isHomePeer, isRealOnLinux, listAddresses, parsePeers, realInterfaces } from '../../src/server/addresses.ts';

const on = (address: string, netmask = '255.255.255.0'): NetworkInterfaceInfo[] => [
  { address, netmask, family: 'IPv4', mac: '00:00:00:00:00:00', internal: false, cidr: null },
];
// Links from a real Linux server: the names of VPN and Docker links do not say what they are.
const server = {
  enp3s0: on('192.168.1.30'),
  homevpn: on('10.8.0.6'),
  'br-0a1b2c3d4e5f': on('172.26.0.1', '255.255.0.0'),
};
const hasDevice = (name: string) => name === 'enp3s0';

test('on Linux only real network cards count', () => {
  const real = realInterfaces(server, 'linux', hasDevice);
  expect(listAddresses(real, 4912)).toEqual([
    { label: 'enp3s0', url: 'http://192.168.1.30:4912', preferred: true },
  ]);
  expect(isHomePeer(real, '192.168.1.30', '192.168.1.77')).toBe(true);
  expect(isHomePeer(real, '10.8.0.6', '10.8.0.9')).toBe(false);
  expect(isHomePeer(real, '172.26.0.1', '172.26.0.5')).toBe(false);
  // A VPN device that asks for the home address of the server.
  expect(isHomePeer(real, '192.168.1.30', '10.8.0.9')).toBe(false);
});

test('on Windows the links stay as they are', () => {
  const windows = { Ethernet: on('192.168.1.5') };
  expect(realInterfaces(windows, 'win32', () => false)).toEqual(windows);
});

test('a specially allowed address comes in only through the home link', () => {
  const real = realInterfaces(server, 'linux', hasDevice);
  const allowed = parsePeers('192.168.50.11');
  expect(isHomePeer(real, '192.168.1.30', '192.168.50.11', allowed)).toBe(true);
  expect(isHomePeer(real, '::ffff:192.168.1.30', '::ffff:192.168.50.11', allowed)).toBe(true);
  expect(isHomePeer(real, '192.168.1.30', '192.168.50.12', allowed)).toBe(false);
  expect(isHomePeer(real, '10.8.0.6', '192.168.50.11', allowed)).toBe(false);
  expect(isHomePeer(real, '192.168.1.30', '192.168.50.11')).toBe(false);
});

test('the list of allowed addresses takes only whole IPv4 addresses', () => {
  expect(parsePeers(undefined)).toEqual([]);
  expect(parsePeers(' 192.168.50.11, 192.168.50.12 ')).toEqual(['192.168.50.11', '192.168.50.12']);
  expect(parsePeers('192.168.50.0/24,*,0.0.0.0/0')).toEqual([]);
});

test('the link to the outside is read from the routing table', () => {
  const table = [
    'Iface\tDestination\tGateway \tFlags\tRefCnt\tUse\tMetric\tMask\t\tMTU\tWindow\tIRTT',
    'eth0\t00000000\t0101A8C0\t0003\t0\t0\t100\t00000000\t0\t0\t0',
    'tun0\t00000000\t0100080A\t0003\t0\t0\t50\t00000080\t0\t0\t0',
    'eth0\t0001A8C0\t00000000\t0001\t0\t0\t100\t00FFFFFF\t0\t0\t0',
    '',
  ].join('\n');
  expect(defaultLinks(table)).toEqual(['eth0']);
  expect(defaultLinks('')).toEqual([]);
});

test.each([
  ['network card', 'eth0', ['/sys/class/net/eth0/device'], '1', true],
  ['LXC container', 'eth0', [], '1', true],
  ['bridge on the host', 'br0', ['/sys/class/net/br0/bridge'], '1', true],
  ['bridge, seen from Docker with the host network', 'br0', ['/sys/class/net/br0/bridge', '/.dockerenv'], '1', true],
  ['Docker with its own network', 'eth0', ['/.dockerenv'], '1', false],
  ['Podman with its own network', 'eth0', ['/run/.containerenv'], '1', false],
  ['VPN of the tap kind', 'tap0', ['/sys/class/net/tap0/tun_flags'], '1', false],
  ['VPN tunnel', 'wg0', [], '65534', false],
])('link with the default route on Linux: %s', (_what, name, paths, type, real) => {
  const route = `Iface\tDestination\tGateway\tFlags\tRefCnt\tUse\tMetric\tMask\n${name}\t00000000\t0101A8C0\t0003\t0\t0\t100\t00000000\n`;
  expect(isRealOnLinux(name, (p) => paths.includes(String(p)), (p) => (p === '/proc/net/route' ? route : type))).toBe(real);
});

test('a link without a card and without the default route is not the home network', () => {
  expect(isRealOnLinux('docker0', (p) => p === '/sys/class/net/docker0/bridge', (p) => (p === '/proc/net/route' ? '' : '1'))).toBe(false);
});
