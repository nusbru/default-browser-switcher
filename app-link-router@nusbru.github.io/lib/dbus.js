export const BUS_NAME = 'org.gnome.Shell.Extensions.AppLinkRouter';
export const OBJECT_PATH = '/org/gnome/Shell/Extensions/AppLinkRouter';
export const INTERFACE_XML = `
<node>
  <interface name="${BUS_NAME}">
    <method name="GetRoute">
      <arg type="a{sv}" direction="out" name="target"/>
    </method>
    <method name="GetActiveApp">
      <arg type="a{sv}" direction="out" name="app"/>
    </method>
    <method name="ListWindows">
      <arg type="aa{sv}" direction="out" name="windows"/>
    </method>
  </interface>
</node>`;
