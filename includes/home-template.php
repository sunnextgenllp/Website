<?php
/** Front page template used by SunNext Site Kit: theme header and footer around the new home page. */
defined( 'ABSPATH' ) || exit;
get_header();
echo sng_home_render(); // phpcs:ignore WordPress.Security.EscapeOutput -- built with escaping in includes/home.php
get_footer();
