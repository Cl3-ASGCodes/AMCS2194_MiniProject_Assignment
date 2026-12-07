export const debugToolsEnabled = () => process.env.NODE_ENV !== 'production'
  && process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER === '1';
