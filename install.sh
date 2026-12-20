#!/usr/bin/env bash
# Installs Screw Labels on Linux, for example on a Raspberry Pi, as a service of the current user:
#
#   curl -fsSL https://github.com/Palifra/screw-labels/releases/latest/download/install.sh | bash
#
# The same command updates it. Needs no administrator and no Node.js; it downloads its own.
#
#   bash install.sh --uninstall       removes the program; the settings and the history stay
#   bash install.sh --from FILE       installs from a screw-labels.tar.gz that you already have
set -euo pipefail

name=screw-labels
releases=https://github.com/Palifra/screw-labels/releases/latest/download
app="$HOME/.local/opt/$name"
data="${XDG_DATA_HOME:-$HOME/.local/share}/$name"
unit="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/$name.service"
port=4912

stop() {
  echo "$1" >&2
  exit 1
}

# Everything is in a function, so that a download that breaks off halfway does nothing.
main() {
  local from='' remove=false
  while [ $# -gt 0 ]; do
    case $1 in
      --uninstall) remove=true ;;
      --from)
        [ $# -gt 1 ] || stop '--from needs a file.'
        from=$(realpath "$2")
        shift
        ;;
      *) stop "Unknown option: $1" ;;
    esac
    shift
  done

  [ "$(uname -s)" = Linux ] || stop 'This installer is for Linux.'
  systemctl --user show-environment > /dev/null 2>&1 ||
    stop 'The service manager of the user (systemd) does not answer. Sign in as the user who will run the program, without sudo or su. For other systems use Docker, see the README.'
  if $remove; then uninstall; else install "$from"; fi
}

uninstall() {
  systemctl --user disable --now "$name" 2> /dev/null || true
  rm -f "$unit"
  rm -rf "$app"
  systemctl --user daemon-reload
  echo "Removed. The settings and the history are in $data"
}

install() {
  local arch work version node
  case $(uname -m) in
    x86_64) arch=x64 ;;
    aarch64) arch=arm64 ;;
    *) stop "There is no Node.js for this processor ($(uname -m)). A Raspberry Pi needs the 64-bit system." ;;
  esac
  work=$(mktemp -d)
  # shellcheck disable=SC2064  # the value of now: the variable is gone when the trap runs
  trap "rm -rf '$work'" EXIT

  if [ -z "$1" ]; then
    echo 'Downloading Screw Labels'
    curl -fsSL "$releases/$name.tar.gz" -o "$work/$name.tar.gz"
    set -- "$work/$name.tar.gz"
  fi
  tar -xzf "$1" -C "$work" --no-same-owner --no-same-permissions
  version=$(cat "$work/$name/node-version")
  node="node-v$version-linux-$arch"

  mkdir -p "$app" "$(dirname "$unit")"
  if [ ! -x "$app/$node/bin/node" ]; then
    echo "Downloading Node.js $version"
    curl -fsSL "https://nodejs.org/dist/v$version/$node.tar.gz" -o "$work/$node.tar.gz"
    curl -fsSL "https://nodejs.org/dist/v$version/SHASUMS256.txt" | grep " $node.tar.gz\$" > "$work/sums"
    (cd "$work" && sha256sum --quiet -c sums) || stop 'The download of Node.js is damaged. Try again.'
    tar -xzf "$work/$node.tar.gz" -C "$work" --no-same-owner "$node/bin/node" "$node/LICENSE"
    "$work/$node/bin/node" --version > /dev/null || stop 'Node.js does not run on this system. It may be too old; use Docker, see the README.'
  fi

  systemctl --user stop "$name" 2> /dev/null || true
  rm -rf "$app/program"
  mv "$work/$name" "$app/program"
  if [ ! -x "$app/$node/bin/node" ]; then
    rm -rf "$app"/node-v*
    mv "$work/$node" "$app/$node"
  fi

  cat > "$unit" << UNIT
[Unit]
Description=Screw Labels
StartLimitIntervalSec=60
StartLimitBurst=5

[Service]
ExecStart="$app/$node/bin/node" "$app/program/src/server/index.ts"
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes

[Install]
WantedBy=default.target
UNIT
  systemctl --user daemon-reload
  systemctl --user enable --quiet "$name"
  systemctl --user restart "$name"

  for _ in $(seq 40); do
    if systemctl --user is-active --quiet "$name" && curl -fs "http://127.0.0.1:$port/api/state" > /dev/null; then
      ready
      return
    fi
    sleep 0.25
  done
  stop "The program did not start. See: journalctl --user -u $name"
}

ready() {
  local user
  user=$(id -un)
  echo "Ready: http://localhost:$port"
  curl -fs "http://127.0.0.1:$port/api/state" | grep -oE '"url":"[^"]+"' | cut -d'"' -f4 | sed 's/^/From another device: /' || true
  # Without this the program would stop when the user signs out.
  if [ "$(loginctl show-user "$user" -p Linger --value 2> /dev/null)" != yes ] && ! loginctl enable-linger 2> /dev/null; then
    echo "To keep it running when you are signed out: sudo loginctl enable-linger $user"
  fi
}

main "$@"
