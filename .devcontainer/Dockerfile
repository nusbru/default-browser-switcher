# Same GNOME release the extension targets (Shell 51).
FROM ubuntu:26.10

RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        gnome-shell mutter-dev-bin gjs gir1.2-gtk-4.0 gir1.2-adw-1 \
        gnome-shell-extension-prefs gsettings-desktop-schemas \
        dbus-daemon dbus-user-session pipewire wireplumber libgl1-mesa-dri \
        tigervnc-standalone-server novnc websockify openbox \
        adwaita-icon-theme fonts-cantarell desktop-file-utils libglib2.0-bin \
        ca-certificates git make procps \
    && rm -rf /var/lib/apt/lists/*

# Ubuntu images ship an "ubuntu" user with UID 1000.
RUN install -d -m 0700 -o ubuntu -g ubuntu /run/user/1000 \
    && install -d -m 1777 /tmp/.X11-unix
ENV XDG_RUNTIME_DIR=/run/user/1000
USER ubuntu
