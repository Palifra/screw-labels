import { existsSync, readFileSync } from 'node:fs';
import { isIPv4 } from 'node:net';
import type { NetworkInterfaceInfo } from 'node:os';
import type { Address } from '../core/api.ts';

const VIRTUAL = /vpn|wireguard|tailscale|zerotier|vethernet|virtualbox|vmware|docker/i;
const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

type Interfaces = NodeJS.Dict<NetworkInterfaceInfo[]>;

const readText = (path: string): string => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
};

/** Names of the links that lead out of this computer, from the Linux routing table. */
export const defaultLinks = (table: string): string[] =>
  table
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter(([, destination, , , , , , mask]) => destination === '00000000' && mask === '00000000')
    .map(([name]) => name!);

/**
 * A network card has a device in /sys. On a bridge and in a system container (LXC) there is no card: there the home
 * network is the Ethernet link (type 1) with the default route. Never a VPN, and that includes the tap kind, which
 * looks like Ethernet but has tun_flags. In Docker's own network everyone may arrive with the address of the gateway,
 * so there only a bridge counts, which is seen with network_mode: host.
 */
export function isRealOnLinux(name: string, exists = existsSync, read = readText): boolean {
  const link = `/sys/class/net/${name}`;
  if (exists(`${link}/tun_flags`)) return false;
  if (exists(`${link}/device`)) return true;
  if (!defaultLinks(read('/proc/net/route')).includes(name) || read(`${link}/type`).trim() !== '1') return false;
  return exists(`${link}/bridge`) || !['/.dockerenv', '/run/.containerenv'].some((path) => exists(path));
}

/** On Linux the names of VPN and Docker links say nothing. On Windows they are known by name, see VIRTUAL. */
export const realInterfaces = (
  ifaces: Interfaces,
  platform: NodeJS.Platform = process.platform,
  isReal: (name: string) => boolean = (name) => isRealOnLinux(name),
): Interfaces =>
  platform === 'linux' ? Object.fromEntries(Object.entries(ifaces).filter(([name]) => isReal(name))) : ifaces;

interface Link {
  label: string;
  ip: string;
  netmask: string;
}

/** Real links to a home network: a private address, without VPN and virtual links. */
const homeLinks = (ifaces: Interfaces): Link[] =>
  Object.entries(ifaces)
    .filter(([label]) => !VIRTUAL.test(label))
    .flatMap(([label, infos]) =>
      (infos ?? [])
        .filter((i) => i.family === 'IPv4' && !i.internal && PRIVATE.test(i.address))
        .map((i) => ({ label, ip: i.address, netmask: i.netmask })),
    );

/** Addresses for opening the page; preferred is the one for the home network. */
export function listAddresses(ifaces: Interfaces, port: number): Address[] {
  const links = homeLinks(ifaces);
  const best = links.find((l) => l.ip.startsWith('192.168.')) ?? links[0];
  return links.map((l) => ({ label: l.label, url: `http://${l.ip}:${port}`, preferred: l === best }));
}

const plain = (address: string) => address.replace(/^::ffff:/, '');
const toNumber = (ip: string) => ip.split('.').reduce((sum, part) => sum * 256 + Number(part), 0);

/** Addresses that are allowed on top, separated by commas. Only whole IPv4 addresses, so that no network is opened. */
export const parsePeers = (text = ''): string[] => text.split(/[\s,]+/).filter((ip) => isIPv4(ip));

/**
 * True for this computer and for devices in the same subnet of some home link.
 * The addresses in allowed may come from another network, but only over a home link.
 */
export function isHomePeer(ifaces: Interfaces, local: string, remote: string, allowed: string[] = []): boolean {
  const [to, from] = [plain(local), plain(remote)];
  if (isIPv4(from) && from.startsWith('127.')) return true;
  const link = homeLinks(ifaces).find((l) => l.ip === to);
  if (!link || !isIPv4(from)) return false;
  if (allowed.includes(from)) return true;
  const size = 2 ** 32 - toNumber(link.netmask);
  return Math.floor(toNumber(from) / size) === Math.floor(toNumber(link.ip) / size);
}
