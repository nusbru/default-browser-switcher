UUID := app-link-router@nusbru.github.io
DEST := $(or $(XDG_DATA_HOME),$(HOME)/.local/share)/gnome-shell/extensions/$(UUID)

.PHONY: all schemas test test-all desktop install uninstall pack

all: schemas

schemas:
	glib-compile-schemas --strict $(UUID)/schemas

test:
	tests/run.sh

# Dev container only: they replace the default browser and the settings.
test-all:
	tests/shell/run-all.sh

desktop:
	.devcontainer/start-desktop.sh

install: schemas
	rm -rf "$(DEST)"
	mkdir -p "$(DEST)"
	cp -r $(UUID)/. "$(DEST)/"
	chmod 755 "$(DEST)/router.js"

# Deactivate the router in the preferences first to restore the old browser.
uninstall:
	rm -rf "$(DEST)"

pack:
	gnome-extensions pack --force --extra-source=lib --extra-source=ui \
		--extra-source=router.js $(UUID)
