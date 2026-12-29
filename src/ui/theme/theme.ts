import {
  ActionIcon,
  AppShell,
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  Combobox,
  Divider,
  Drawer,
  Menu,
  Modal,
  NavLink,
  NumberInput,
  PasswordInput,
  Popover,
  Progress,
  ScrollArea,
  SegmentedControl,
  Select,
  Slider,
  Switch,
  Tabs,
  TextInput,
  Textarea,
  UnstyledButton,
  createTheme,
  type MantineColorsTuple,
} from '@mantine/core';
import { variantColorResolver } from './variant-color-resolver';
import actionIconClasses from './components/ActionIcon.module.css';
import avatarClasses from './components/Avatar.module.css';
import appShellClasses from './components/AppShell.module.css';
import badgeClasses from './components/Badge.module.css';
import buttonClasses from './components/Button.module.css';
import cardClasses from './components/Card.module.css';
import segmentedClasses from './components/SegmentedControl.module.css';
import switchClasses from './components/Switch.module.css';
import checkboxClasses from './components/Checkbox.module.css';
import drawerClasses from './components/Drawer.module.css';
import modalClasses from './components/Modal.module.css';
import dividerClasses from './components/Divider.module.css';
import numberInputClasses from './components/NumberInput.module.css';
import navLinkClasses from './components/NavLink.module.css';
import popoverClasses from './components/Popover.module.css';
import progressClasses from './components/Progress.module.css';
import sliderClasses from './components/Slider.module.css';
import tabsClasses from './components/Tabs.module.css';
import scrollAreaClasses from './components/ScrollArea.module.css';

// Form-scanning browser extensions add attributes (e.g. fdprocessedid) to inputs and buttons before hydration.
// Silences that element-level warning only; children are still checked.
const ignoreExtensionAttrs = { suppressHydrationWarning: true } as const;

// Fallback shades only (Mantine requires real colours here). Live colours come from tokens.css.
const brand: MantineColorsTuple = [
  '#e8eafe', '#d6dafd', '#b9c0fa', '#98a1f4', '#7882ec',
  '#5a5fe0', '#4338ca', '#3730a3', '#2a257d', '#1d1a57',
];
const danger: MantineColorsTuple = [
  '#feeceb', '#fdd9d7', '#fbb4af', '#f68a82', '#ef5b50',
  '#d9392d', '#b42318', '#912018', '#6e1812', '#4b100c',
];

export const theme = createTheme({
  primaryColor: 'brand',
  primaryShade: 6,
  colors: { brand, danger },
  fontFamily: 'var(--tw-font-body)',
  fontFamilyMonospace: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  headings: { fontFamily: 'var(--tw-font-heading)', fontWeight: '700' },
  radius: {
    xs: 'var(--tw-radius-xs)',
    sm: 'var(--tw-radius-sm)',
    md: 'var(--tw-radius-md)',
    lg: 'var(--tw-radius-lg)',
    xl: 'var(--tw-radius-xl)',
  },
  defaultRadius: 'md',
  cursorType: 'pointer',
  variantColorResolver,
  components: {
    AppShell: AppShell.extend({ classNames: appShellClasses }),
    // Buttons and segmented controls at the standard size are 36 px tall on larger screens and 42 px on phones
    // (an easier tap): the --tw-control-* tokens in tokens.css change with the screen width. Other sizes are as set.
    Button: Button.extend({
      defaultProps: { size: 'sm', ...ignoreExtensionAttrs },
      classNames: buttonClasses,
      vars: (_theme, props) => ({
        root:
          props.size === 'sm'
            ? { '--button-height': 'var(--tw-control-height)', '--button-padding-x': 'var(--tw-control-padding-x)' }
            : {},
      }),
    }),
    ActionIcon: ActionIcon.extend({
      defaultProps: { size: 'xl', variant: 'subtle', ...ignoreExtensionAttrs },
      classNames: actionIconClasses,
    }),
    // Menu triggers, the avatar button and tabs: also targeted by form-filling extensions
    UnstyledButton: UnstyledButton.extend({ defaultProps: ignoreExtensionAttrs }),
    // Initials sit on the theme's soft primary tint (Mantine's default is grey); a photo covers it when set
    Avatar: Avatar.extend({
      classNames: avatarClasses,
      vars: () => ({
        root: {
          '--avatar-bg': 'var(--tw-primary-light)',
          '--avatar-color': 'var(--tw-primary-light-text)',
          '--avatar-bd': '0',
          // Always a circle, whatever the theme's corner radius
          '--avatar-radius': '50%',
        },
      }),
    }),
    Badge: Badge.extend({ defaultProps: { variant: 'light', size: 'md' }, classNames: badgeClasses }),
    Card: Card.extend({ defaultProps: { withBorder: true, padding: 'lg' }, classNames: cardClasses }),
    SegmentedControl: SegmentedControl.extend({
      defaultProps: { size: 'sm' },
      classNames: segmentedClasses,
      vars: (_theme, props) => ({ root: props.size === 'sm' ? { '--sc-padding': 'var(--tw-sc-padding)' } : {} }),
    }),
    Switch: Switch.extend({ defaultProps: { size: 'md' }, classNames: switchClasses }),
    // Slider: a sunken trough, a glossy fill and a glass knob
    Slider: Slider.extend({ defaultProps: { size: 8, thumbSize: 24, label: null }, classNames: sliderClasses }),
    // Underline tabs with a tinted hover (Tabs.module.css)
    Tabs: Tabs.extend({ classNames: tabsClasses }),
    // Checkbox doesn't use variantColorResolver, so take the live primary colour from tokens.css directly
    Checkbox: Checkbox.extend({
      classNames: checkboxClasses,
      vars: () => ({ root: { '--checkbox-color': 'var(--tw-primary)' } }),
    }),
    TextInput: TextInput.extend({ defaultProps: { size: 'md', ...ignoreExtensionAttrs } }),
    PasswordInput: PasswordInput.extend({ defaultProps: ignoreExtensionAttrs }),
    Textarea: Textarea.extend({ defaultProps: ignoreExtensionAttrs }),
    Select: Select.extend({ defaultProps: { size: 'md', allowDeselect: false, ...ignoreExtensionAttrs } }),
    NumberInput: NumberInput.extend({
      defaultProps: { size: 'md', hideControls: true, thousandSeparator: ',', decimalScale: 2, ...ignoreExtensionAttrs },
      classNames: numberInputClasses,
    }),
    Divider: Divider.extend({ classNames: dividerClasses }),
    // Glass: sunken track, glossy glowing fills (Progress.module.css); flat without Glass
    Progress: Progress.extend({ classNames: progressClasses }),
    // Long modals and drawers scroll inside Mantine's thin overlay scroll bar (ScrollArea.module.css), not the browser's
    Drawer: Drawer.extend({ defaultProps: { scrollAreaComponent: ScrollArea.Autosize }, classNames: drawerClasses }),
    Modal: Modal.extend({ defaultProps: { scrollAreaComponent: ScrollArea.Autosize }, classNames: modalClasses }),
    ScrollArea: ScrollArea.extend({ classNames: scrollAreaClasses }),
    // Glass (self-lit): active side-bar section as tinted glass; menus, drop-downs, drawers and modals frosted
    NavLink: NavLink.extend({ classNames: navLinkClasses }),
    Popover: Popover.extend({ classNames: { dropdown: popoverClasses.dropdown } }),
    Menu: Menu.extend({ classNames: { dropdown: popoverClasses.menu } }),
    Combobox: Combobox.extend({ classNames: { dropdown: popoverClasses.dropdown } }),
  },
});