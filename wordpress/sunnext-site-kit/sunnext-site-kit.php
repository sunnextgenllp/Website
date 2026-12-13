<?php
/**
 * Plugin Name: SunNext Site Kit
 * Description: SunNext Gen brand colours for the Solak theme, trust and certificate sections, footer business details, and the SunNext product catalogue for WooCommerce.
 * Version:     1.2.0
 * Author:      SunNext Gen LLP
 * Requires PHP: 7.4
 * Text Domain: sunnext-site-kit
 *
 * Deactivating the plugin removes the colours and sections again. Imported products stay in WooCommerce.
 */

defined( 'ABSPATH' ) || exit;

// Only one copy may run (for example the Git-deployed folder and an older uploaded one).
if ( defined( 'SNG_KIT_VERSION' ) ) {
	return;
}
define( 'SNG_KIT_FILE', __FILE__ );
require __DIR__ . '/includes/kit.php';
