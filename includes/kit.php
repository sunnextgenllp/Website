<?php
/** SunNext Site Kit: everything the plugin does. Loaded by sunnext-site-kit.php. */

defined( 'ABSPATH' ) || exit;

const SNG_KIT_VERSION = '1.3.0';
const SNG_BATCH       = 12; // products per import step, keeps each request short

/** Business details shown on the site. */
function sng_biz() {
	return array(
		'name'     => 'SunNext Gen LLP',
		'phone'    => '+91 98966 32882',
		'tel'      => '+919896632882',
		'whatsapp' => '919896632882',
		'email'    => 'info@sunnextgen.com',
		'address'  => 'Ground Floor, Shop No. 6G, Nigam Complex, Rishi Nagar, Dhobi Ghaat Road, Hisar, Haryana 125001',
		'gstin'    => '06AFXFS0395C1ZN',
		'udyam'    => 'UDYAM-HR-06-0090345',
		'dipp'     => 'DIPP275521',
		'maps'     => 'https://maps.google.com/?cid=14298327436145088769',
	);
}

/** Shop categories in the catalogue, mapped onto the categories the site already has. */
function sng_category_map() {
	return array(
		'Structure kits'       => 'Solar Structures & Mounting',
		'Structure parts'      => 'Solar Structures & Mounting',
		'Kits'                 => 'General Solar Products',
		'ACDB / DCDB'          => 'AC & DC Boxes',
		'Enclosures'           => 'AC & DC Boxes',
		'Earthing'             => 'Earthing & Protection',
		'Lightning protection' => 'Earthing & Protection',
		'Cables'               => 'Cables & Connectors',
		'Spare parts'          => 'Solar Accessories',
		'Accessories'          => 'Solar Accessories',
		'Fasteners'            => 'Solar Accessories',
		'Cable management'     => 'Cables Accessories',
		'Safety'               => 'General Solar Products',
	);
}

/* ------------------------------------------------------------------ */
/* Look: colours, fonts and the new sections                           */
/* ------------------------------------------------------------------ */

add_action( 'wp_enqueue_scripts', function () {
	wp_enqueue_style( 'sng-poppins', 'https://fonts.googleapis.com/css2?family=Poppins:wght@600;700;800&display=swap', array(), null );
}, 20 );

// Printed late and inline so it wins over the theme and survives page caching.
add_action( 'wp_head', function () {
	$css = file_get_contents( dirname( SNG_KIT_FILE ) . '/assets/site.css' );
	if ( $css ) {
		echo "<style id=\"sng-kit-css\">\n" . $css . "\n</style>\n"; // phpcs:ignore WordPress.Security.EscapeOutput -- our own static file
	}
}, 999 );

/** Rewrites the finished front-end page: theme blue to SunNext green, plus the extra sections. */
add_action( 'template_redirect', function () {
	if ( is_admin() || wp_doing_ajax() || is_feed() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
		return;
	}
	$GLOBALS['sng_banner'] = sng_banner();
	ob_start( 'sng_filter_page' );
}, 1 );

// LiteSpeed Cache inlines the theme CSS after our buffer has run, so recolour its final output too.
add_filter( 'litespeed_buffer_after', 'sng_recolor', 20 );

/** Theme blue to SunNext green, in markup and inline CSS. */
function sng_recolor( $html ) {
	if ( ! is_string( $html ) || stripos( $html, '<html' ) === false ) {
		return $html;
	}
	$html = str_ireplace( array( '#1e73be', '#1E73BE' ), '#0b6b3a', $html );
	return preg_replace( '/rgb(a?)\(\s*30\s*,\s*115\s*,\s*190\s*([,)])/i', 'rgb$1(11,107,58$2', $html );
}

/** Title and crumbs for the empty page banner on shop pages (the theme leaves it blank). */
function sng_banner() {
	$shop  = function_exists( 'wc_get_page_permalink' ) ? wc_get_page_permalink( 'shop' ) : home_url( '/' );
	$trail = array( array( home_url( '/' ), 'Home' ) );
	$woo   = function_exists( 'is_woocommerce' );
	if ( $woo && is_shop() ) {
		$title = 'Solar products';
	} elseif ( $woo && ( is_product_category() || is_product_tag() ) ) {
		$title   = single_term_title( '', false );
		$trail[] = array( $shop, 'Shop' );
	} elseif ( $woo && is_product() ) {
		$title   = get_the_title( get_queried_object_id() );
		$trail[] = array( $shop, 'Shop' );
		$terms   = get_the_terms( get_queried_object_id(), 'product_cat' );
		if ( $terms && ! is_wp_error( $terms ) ) {
			$trail[] = array( get_term_link( $terms[0] ), $terms[0]->name );
		}
	} elseif ( is_front_page() ) {
		return '';
	} elseif ( is_singular() ) {
		$title = get_the_title( get_queried_object_id() );
		if ( is_singular( 'post' ) ) {
			$trail[] = array( get_permalink( get_option( 'page_for_posts' ) ) ?: home_url( '/' ), 'Blog' );
		}
	} elseif ( is_home() ) {
		$title = 'Blog';
	} elseif ( is_search() ) {
		$title = 'Search results';
	} elseif ( is_404() ) {
		$title = 'Page not found';
	} elseif ( is_archive() ) {
		$title = wp_strip_all_tags( get_the_archive_title() );
	} else {
		return '';
	}
	if ( $title === '' ) {
		return '';
	}
	$out = '<div class="breadcumb-content sng-banner"><h1 class="breadcumb-title">' . esc_html( $title ) . '</h1><ul class="breadcumb-menu">';
	foreach ( $trail as $t ) {
		$out .= '<li><a href="' . esc_url( $t[0] ) . '">' . esc_html( $t[1] ) . '</a></li>';
	}
	return $out . '<li>' . esc_html( $title ) . '</li></ul></div>';
}

function sng_filter_page( $html ) {
	if ( stripos( $html, '<html' ) === false ) {
		return $html;
	}
	$html = sng_recolor( $html );
	// Fill the theme's page banner when it is empty; hide it only if it stays empty.
	$empty = '#<div class="breadcumb-content">\s*</div>#';
	if ( ! empty( $GLOBALS['sng_banner'] ) ) {
		$html = preg_replace( $empty, $GLOBALS['sng_banner'], $html, 1 );
	}
	if ( preg_match( $empty, $html ) ) {
		$html = preg_replace( '/<body\b([^>]*?)class="/', '<body$1class="sng-no-banner ', $html, 1 );
	}
	// One H1 per page: the home slider repeats its heading as H1 on every slide.
	$n    = 0;
	$html = preg_replace_callback( '#<h1(\s[^>]*class="[^"]*hero-title[^"]*"[^>]*)>(.*?)</h1>#s', function ( $m ) use ( &$n ) {
		$inner = preg_replace( '#<img[^>]*src=""[^>]*>#', '', $m[2] );
		return ++$n === 1 ? '<h1' . $m[1] . '>' . $inner . '</h1>' : '<h2' . $m[1] . '>' . $inner . '</h2>';
	}, $html );

	// Home page sections (Elementor container ids of the home page).
	$html = sng_insert_before( $html, 'elementor-element-6decf59', sng_trust_bar() );
	$html = sng_insert_before( $html, 'elementor-element-9822491', sng_certificates() );
	$html = sng_insert_before( $html, 'elementor-element-1689562', sng_category_grid() );
	// Footer: business details above the copyright line.
	$html = sng_insert_before( $html, 'elementor-element-6f3f84c', sng_footer_details() );
	return $html;
}

/** Inserts $insert before the opening <div> of the first element with class $class. */
function sng_insert_before( $html, $class, $insert ) {
	if ( $insert === '' ) {
		return $html;
	}
	// Match the element's own opening tag, never a CSS rule that mentions the class.
	$re = '/<div\b[^>]*\bclass=["\']?[^"\'>]*\b' . preg_quote( $class, '/' ) . '\b/';
	if ( ! preg_match( $re, $html, $m, PREG_OFFSET_CAPTURE ) ) {
		return $html;
	}
	return substr_replace( $html, $insert, $m[0][1], 0 );
}

function sng_img( $file ) {
	return esc_url( plugins_url( 'images/' . $file, SNG_KIT_FILE ) );
}

function sng_trust_bar() {
	$items = array(
		'ISO 9001, ISO 14001 and ISO 45001 certified',
		'MSME (Udyam) registered',
		'Startup India (DPIIT) recognised',
		'BNI member, Pragati chapter',
		'GST invoice on every order',
		'Hot-dip galvanised and copper-bonded parts',
	);
	$out = '<div class="sng-trust" aria-label="Why buy from SunNext Gen"><div class="sng-wrap"><ul>';
	foreach ( $items as $i ) {
		$out .= '<li><span aria-hidden="true">&#10003;</span>' . esc_html( $i ) . '</li>';
	}
	return $out . '</ul></div></div>';
}

function sng_certificates() {
	$b     = sng_biz();
	$certs = array(
		array( 'iso-9001', 'ISO 9001:2015', 'Quality management system', '305026070620Q' ),
		array( 'iso-14001', 'ISO 14001:2015', 'Environmental management system', '305026070621E' ),
		array( 'iso-45001', 'ISO 45001:2018', 'Occupational health and safety', '305026070622HS' ),
		array( 'msme-udyam', 'MSME (Udyam)', $b['udyam'], '' ),
		array( 'startup-india', 'Startup India', 'DPIIT recognised, ' . $b['dipp'], '' ),
	);
	$out = '<section class="sng-certs"><div class="sng-wrap"><span class="sng-eyebrow">Certified and recognised</span>'
		. '<h2>Buy from a registered, audited manufacturer</h2>'
		. '<p class="sng-lead">Our quality, environment and health-and-safety systems are certified by QRO Certification (IAF member) for manufacturing, supply, installation and maintenance of solar structures and accessories, and solar EPC projects. Every order comes with a GST invoice from ' . esc_html( $b['name'] ) . ', GSTIN ' . esc_html( $b['gstin'] ) . '.</p><div class="sng-cert-grid">';
	foreach ( $certs as $c ) {
		$iso   = '' !== $c[3];
		$thumb = sng_img( $c[0] . ( $iso ? '-400.webp' : '-800.webp' ) );
		$full  = sng_img( $c[0] . ( $iso ? '-1200.webp' : '-1600.webp' ) );
		$pdf   = $iso ? plugins_url( 'docs/sunnext-gen-llp-' . $c[0] . '-' . ( 'iso-45001' === $c[0] ? '2018' : '2015' ) . '.pdf', SNG_KIT_FILE ) : '';
		$meta  = $iso ? '<small>Cert. no. ' . esc_html( $c[3] ) . ' &middot; valid to 5 July 2029</small><a class="sng-cert-pdf" href="' . esc_url( $pdf ) . '" target="_blank" rel="noopener">View PDF</a>' : '';
		$out  .= '<figure class="sng-cert"><a href="' . $full . '" target="_blank" rel="noopener"><img src="' . $thumb . '" alt="' . esc_attr( $c[1] . ' certificate of SunNext Gen LLP' ) . '" loading="lazy" width="400" height="300"></a>'
			. '<figcaption><b>' . esc_html( $c[1] ) . '</b><span>' . esc_html( $c[2] ) . '</span>' . $meta . '</figcaption></figure>';
	}
	$out .= '</div><p class="sng-cert-note">ISO certificates can be checked at <a href="https://www.qrocert.org" target="_blank" rel="noopener nofollow">qrocert.org</a> using the certificate number.</p>';
	return $out . '</div></div></section>';
}

function sng_category_grid() {
	if ( ! taxonomy_exists( 'product_cat' ) ) {
		return '';
	}
	$terms = get_terms( array( 'taxonomy' => 'product_cat', 'hide_empty' => true, 'parent' => 0 ) );
	if ( is_wp_error( $terms ) || ! $terms ) {
		return '';
	}
	$out = '<section class="sng-cats"><div class="sng-wrap"><div class="sng-cats-head"><div><span class="sng-eyebrow">Shop by category</span>'
		. '<h2>Everything between the panel and the grid</h2></div><a class="sng-btn" href="' . esc_url( function_exists( 'wc_get_page_permalink' ) ? wc_get_page_permalink( 'shop' ) : home_url( '/shop/' ) ) . '">See all products</a></div><div class="sng-cat-grid">';
	foreach ( $terms as $t ) {
		if ( $t->slug === 'uncategorized' ) {
			continue;
		}
		$thumb = (int) get_term_meta( $t->term_id, 'thumbnail_id', true );
		$img   = $thumb ? wp_get_attachment_image( $thumb, 'medium', false, array( 'loading' => 'lazy', 'alt' => '' ) ) : '';
		$out  .= '<a class="sng-cat" href="' . esc_url( get_term_link( $t ) ) . '"><span class="sng-cat-img">' . $img . '</span><b>' . esc_html( $t->name ) . '</b><span>' . (int) $t->count . ' products &rarr;</span></a>';
	}
	return $out . '</div></div></section>';
}

function sng_footer_details() {
	$b = sng_biz();
	return '<div class="sng-foot"><div class="sng-wrap">'
		. '<p><b>' . esc_html( $b['name'] ) . '</b> &middot; ' . esc_html( $b['address'] ) . ' &middot; <a href="' . esc_url( $b['maps'] ) . '" target="_blank" rel="noopener">Directions</a></p>'
		. '<p><a href="tel:' . esc_attr( $b['tel'] ) . '">' . esc_html( $b['phone'] ) . '</a> &middot; <a href="mailto:' . esc_attr( $b['email'] ) . '">' . esc_html( $b['email'] ) . '</a> &middot; <a href="https://wa.me/' . esc_attr( $b['whatsapp'] ) . '" target="_blank" rel="noopener">WhatsApp</a></p>'
		. '<p>GSTIN ' . esc_html( $b['gstin'] ) . ' &middot; ' . esc_html( $b['udyam'] ) . ' &middot; ISO 9001:2015 &middot; ISO 14001:2015 &middot; ISO 45001:2018 &middot; Startup India (DPIIT) &middot; BNI Pragati, Urban Haryana</p>'
		. '</div></div>';
}

/* ------------------------------------------------------------------ */
/* WooCommerce: price on request and enquiry buttons                   */
/* ------------------------------------------------------------------ */

function sng_enquiry_url( $product ) {
	$text = 'Hello SunNext Gen, please send me a price for ' . $product->get_name() . ' (' . $product->get_sku() . ').';
	return 'https://wa.me/' . sng_biz()['whatsapp'] . '?text=' . rawurlencode( $text );
}

/*
 * Theme fix: Solak's woocommerce_short_description filter echoes the text
 * instead of returning it. That prints product text in front of the
 * WooCommerce Store API's JSON (used by cart and checkout blocks) and
 * doubles it on pages that echo the filter's result. Replace it with a
 * filter that returns the cleaned text.
 */
add_action( 'after_setup_theme', function () {
	if ( has_filter( 'woocommerce_short_description', 'woocommerce_new_short_description' ) ) {
		remove_filter( 'woocommerce_short_description', 'woocommerce_new_short_description', 10 );
		add_filter( 'woocommerce_short_description', 'wp_kses_post', 10 );
	}
}, 99 );

/*
 * Products without a photo: show a neat SunNext tile instead of an empty
 * card. Done at display time, so a real photo added later simply replaces it.
 */
add_filter( 'has_post_thumbnail', function ( $has, $post ) {
	return $has || ( ! is_admin() && get_post_type( $post ) === 'product' );
}, 10, 2 );

add_filter( 'post_thumbnail_html', function ( $html, $post_id ) {
	if ( $html !== '' || is_admin() || get_post_type( $post_id ) !== 'product' ) {
		return $html;
	}
	return '<span class="sng-noimg"><img src="' . sng_img( 'photo-soon.svg' ) . '" alt="" width="480" height="360"><span>'
		. esc_html( get_the_title( $post_id ) ) . '<small>Photo on request</small></span></span>';
}, 10, 2 );

add_filter( 'woocommerce_product_tabs', function ( $tabs ) {
	unset( $tabs['reviews'] );
	return $tabs;
}, 98 );

add_filter( 'woocommerce_empty_price_html', function ( $html, $product ) {
	return '<span class="sng-por">Price on request</span>';
}, 10, 2 );

add_filter( 'woocommerce_get_price_suffix', function ( $suffix, $product ) {
	return $product->get_price() !== '' ? ' <small class="sng-gst">+ 18% GST</small>' : $suffix;
}, 10, 2 );

add_filter( 'woocommerce_loop_add_to_cart_link', function ( $link, $product ) {
	if ( $product->get_price() === '' ) {
		return '<a class="button sng-ask" href="' . esc_url( sng_enquiry_url( $product ) ) . '" target="_blank" rel="noopener">Ask for price</a>';
	}
	return $link;
}, 10, 2 );

add_action( 'woocommerce_single_product_summary', function () {
	global $product;
	if ( $product && $product->get_price() === '' ) {
		echo '<p><a class="button sng-ask" href="' . esc_url( sng_enquiry_url( $product ) ) . '" target="_blank" rel="noopener">Ask for price on WhatsApp</a> '
			. '<a class="sng-call" href="tel:' . esc_attr( sng_biz()['tel'] ) . '">or call ' . esc_html( sng_biz()['phone'] ) . '</a></p>';
	}
}, 31 );

/* ------------------------------------------------------------------ */
/* SEO                                                                  */
/* ------------------------------------------------------------------ */

/** True on the production domain only; preview and staging copies stay out of Google. */
function sng_is_live() {
	$host = wp_parse_url( home_url(), PHP_URL_HOST );
	return (bool) preg_match( '/(^|\.)sunnextgen\.com$/i', (string) $host );
}

add_filter( 'wp_robots', function ( $robots ) {
	if ( ! sng_is_live() ) {
		$robots = array( 'noindex' => true, 'nofollow' => true );
	}
	return $robots;
}, 99 );

add_filter( 'rank_math/frontend/robots', function ( $robots ) {
	if ( ! sng_is_live() ) {
		$robots = array( 'index' => 'noindex', 'follow' => 'nofollow' );
	}
	return $robots;
}, 99 );

/** Meta descriptions for products and product categories, written from the catalogue. */
function sng_meta_description( $desc ) {
	if ( function_exists( 'is_product' ) && is_product() ) {
		$product = wc_get_product( get_queried_object_id() );
		if ( ! $product ) {
			return $desc;
		}
		$text  = trim( wp_strip_all_tags( $product->get_description() ) );
		$price = $product->get_price() !== '' ? 'Price ' . html_entity_decode( wp_strip_all_tags( wc_price( $product->get_price() ) ) ) . ' + GST.' : 'Ask for price on WhatsApp.';
		$out   = $product->get_name() . ': ' . $price . ' ' . ( $text ? rtrim( $text, '.' ) . '. ' : '' ) . 'From SunNext Gen LLP, Hisar, with GST invoice and dispatch across India.';
		return wp_html_excerpt( $out, 158, '…' );
	}
	if ( function_exists( 'is_product_category' ) && is_product_category() ) {
		$term = get_queried_object();
		if ( $term && trim( wp_strip_all_tags( $term->description ) ) === '' ) {
			return wp_html_excerpt( 'Buy ' . $term->name . ' online from SunNext Gen LLP, Hisar, Haryana: ' . (int) $term->count . ' products for solar projects, with GST invoice and dispatch across India.', 158, '…' );
		}
	}
	return $desc;
}
add_filter( 'rank_math/frontend/description', 'sng_meta_description', 20 );
add_filter( 'rank_math/opengraph/facebook/og_description', 'sng_meta_description', 20 );
add_filter( 'rank_math/opengraph/twitter/twitter_description', 'sng_meta_description', 20 );

/** Gives the shop categories a short description once (Rank Math and Google use it), never overwriting one. */
function sng_category_texts() {
	return array(
		'Solar Structures & Mounting' => 'Hot-dip galvanised and pre-galvanised solar mounting structures, kits and parts: columns, rafters, purlins, base plates, clamps and fasteners for rooftop and ground-mount plants.',
		'General Solar Products'      => 'Complete solar balance-of-system kits, earthing kits and site safety items for solar installers, EPC companies and project buyers.',
		'AC & DC Boxes'               => 'ACDB and DCDB distribution boxes for solar plants, single and three phase, plus ABS and polycarbonate junction boxes and enclosures.',
		'Earthing & Protection'       => 'Earthing electrodes, rods, plates, strips, wires, backfill compound, pit covers and lightning arresters in GI, copper-bonded and copper.',
		'Cables & Connectors'         => 'Solar DC cable, flexible copper AC cable and MC4 connectors for solar power plants.',
		'Cables Accessories'          => 'Cable trays, ties, lugs, glands, ferrules, conduits, HDPE and DWC pipes for neat and safe solar cable routing.',
		'Solar Accessories'           => 'Spare parts and accessories for solar plants: MCBs, SPDs, fuses, MC4 tools, nuts, bolts, anchors and clamps.',
	);
}
add_action( 'init', function () {
	if ( get_option( 'sng_kit_cat_text' ) === SNG_KIT_VERSION || ! taxonomy_exists( 'product_cat' ) ) {
		return;
	}
	foreach ( sng_category_texts() as $name => $text ) {
		$term = get_term_by( 'name', $name, 'product_cat' );
		if ( $term && trim( wp_strip_all_tags( $term->description ) ) === '' ) {
			wp_update_term( $term->term_id, 'product_cat', array( 'description' => $text ) );
		}
	}
	update_option( 'sng_kit_cat_text', SNG_KIT_VERSION, false );
}, 30 );

/* ------------------------------------------------------------------ */
/* Speed: drop scripts visitors never use                               */
/* ------------------------------------------------------------------ */

add_action( 'init', function () {
	remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
	remove_action( 'wp_print_styles', 'print_emoji_styles' );
	remove_action( 'wp_head', 'wp_oembed_add_host_js' );
	remove_action( 'wp_head', 'rsd_link' );
	remove_action( 'wp_head', 'wlwmanifest_link' );
	remove_action( 'wp_head', 'wp_generator' );
	remove_action( 'wp_head', 'wp_shortlink_wp_head' );
	add_filter( 'emoji_svg_url', '__return_false' );
} );

add_action( 'wp_enqueue_scripts', function () {
	if ( ! is_user_logged_in() ) {
		wp_dequeue_style( 'dashicons' );
	}
	wp_dequeue_script( 'wp-embed' );
	// The agency's "Custom Plugin" ships a stylesheet that only paints the site blue; our green replaces it.
	wp_dequeue_style( 'custom-theme-blue-color-css' );
}, 120 );

/* ------------------------------------------------------------------ */
/* Product import (runs in small steps in the background)              */
/* ------------------------------------------------------------------ */

register_activation_hook( SNG_KIT_FILE, 'sng_activate' );
function sng_activate() {
	update_option( 'sng_kit_import', array( 'next' => 0, 'done' => 0, 'errors' => array(), 'started' => time() ), false );
	wp_schedule_single_event( time() + 5, 'sng_import_step' );
	sng_purge_cache();
}

register_deactivation_hook( SNG_KIT_FILE, function () {
	wp_clear_scheduled_hook( 'sng_import_step' );
	sng_purge_cache();
} );

function sng_purge_cache() {
	do_action( 'litespeed_purge_all' );
}

function sng_catalog() {
	$raw = file_get_contents( dirname( SNG_KIT_FILE ) . '/data/catalog.json' );
	$all = $raw ? json_decode( $raw, true ) : array();
	return is_array( $all ) ? $all : array();
}

add_action( 'sng_import_step', 'sng_import_step' );
function sng_import_step() {
	if ( ! class_exists( 'WooCommerce' ) ) {
		return;
	}
	$state = get_option( 'sng_kit_import' );
	if ( ! is_array( $state ) ) {
		return;
	}
	$all = sng_catalog();
	$end = min( count( $all ), $state['next'] + SNG_BATCH );
	for ( $i = $state['next']; $i < $end; $i++ ) {
		try {
			sng_import_one( $all[ $i ] );
			$state['done']++;
		} catch ( \Throwable $e ) {
			$state['errors'][] = $all[ $i ]['sku'] . ': ' . $e->getMessage();
		}
	}
	$state['next'] = $end;
	if ( $end < count( $all ) ) {
		wp_schedule_single_event( time() + 2, 'sng_import_step' );
	} else {
		$state['finished'] = time();
		sng_purge_cache();
	}
	update_option( 'sng_kit_import', $state, false );
}

function sng_term_id( $name ) {
	$t = get_term_by( 'name', $name, 'product_cat' );
	if ( $t ) {
		return (int) $t->term_id;
	}
	$r = wp_insert_term( $name, 'product_cat' );
	return is_wp_error( $r ) ? 0 : (int) $r['term_id'];
}

function sng_import_one( $p ) {
	$id      = wc_get_product_id_by_sku( $p['sku'] );
	$product = $id ? wc_get_product( $id ) : new WC_Product_Simple();
	$map     = sng_category_map();
	$cat     = isset( $map[ $p['category'] ] ) ? $map[ $p['category'] ] : 'General Solar Products';
	$unit    = isset( $p['unit'] ) ? $p['unit'] : 'pcs';

	$product->set_name( $p['name'] );
	if ( ! $id ) {
		$product->set_slug( $p['slug'] );
		$product->set_sku( $p['sku'] );
		$product->set_status( 'publish' );
	}
	$product->set_regular_price( isset( $p['price'] ) ? (string) $p['price'] : '' );
	$product->set_description( wpautop( esc_html( isset( $p['desc'] ) ? $p['desc'] : '' ) ) );
	$short = '<p><b>Sizes and options:</b> ' . esc_html( isset( $p['variants'] ) ? $p['variants'] : 'On request' ) . '</p>'
		. '<p>Sold per ' . esc_html( $unit ) . '. GST 18% extra; GST invoice from SunNext Gen LLP. Made to order, dispatched from Hisar, Haryana.</p>';
	$product->set_short_description( $short );
	$product->set_tax_status( 'taxable' );
	$product->set_manage_stock( false );
	$product->set_stock_status( 'instock' );
	$term = sng_term_id( $cat );
	if ( $term ) {
		$product->set_category_ids( array( $term ) );
	}
	if ( ! $product->get_image_id() && ! empty( $p['images'][0] ) ) {
		$att = sng_attach( $p['images'][0], $p['name'] );
		if ( $att ) {
			$product->set_image_id( $att );
			if ( $term && ! get_term_meta( $term, 'thumbnail_id', true ) ) {
				update_term_meta( $term, 'thumbnail_id', $att );
			}
		}
	}
	$product->update_meta_data( '_sng_kit', SNG_KIT_VERSION );
	$product->save();
}

/** Copies a bundled image into the media library once and returns its attachment id. */
function sng_attach( $img, $title ) {
	$w    = max( $img['widths'] );
	$file = basename( $img['base'] ) . '-' . $w . '.webp';
	$src  = dirname( SNG_KIT_FILE ) . '/images/' . $file;
	if ( ! file_exists( $src ) ) {
		return 0;
	}
	$found = get_posts( array( 'post_type' => 'attachment', 'meta_key' => '_sng_kit_file', 'meta_value' => $file, 'fields' => 'ids', 'numberposts' => 1 ) );
	if ( $found ) {
		return (int) $found[0];
	}
	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/media.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';
	$tmp = wp_tempnam( $file );
	copy( $src, $tmp );
	$id = media_handle_sideload( array( 'name' => $file, 'tmp_name' => $tmp ), 0, $title );
	if ( is_wp_error( $id ) ) {
		@unlink( $tmp ); // phpcs:ignore
		throw new \RuntimeException( $id->get_error_message() );
	}
	update_post_meta( $id, '_wp_attachment_image_alt', isset( $img['alt'] ) ? $img['alt'] : $title );
	update_post_meta( $id, '_sng_kit_file', $file );
	return (int) $id;
}

/* ------------------------------------------------------------------ */
/* Tools > SunNext Site Kit: import status and re-run                  */
/* ------------------------------------------------------------------ */

add_action( 'admin_menu', function () {
	add_management_page( 'SunNext Site Kit', 'SunNext Site Kit', 'manage_woocommerce', 'sng-kit', 'sng_admin_page' );
} );

add_action( 'admin_post_sng_kit_import', function () {
	if ( ! current_user_can( 'manage_woocommerce' ) ) {
		wp_die( 'Not allowed' );
	}
	check_admin_referer( 'sng_kit_import' );
	sng_activate();
	wp_safe_redirect( admin_url( 'tools.php?page=sng-kit&started=1' ) );
	exit;
} );

function sng_admin_page() {
	$s     = get_option( 'sng_kit_import', array() );
	$total = count( sng_catalog() );
	echo '<div class="wrap"><h1>SunNext Site Kit</h1>';
	echo '<p>Products in the bundled catalogue: <b>' . (int) $total . '</b>. Imported or updated: <b>' . (int) ( isset( $s['done'] ) ? $s['done'] : 0 ) . '</b>';
	echo empty( $s['finished'] ) ? ' (import running in the background; reload to see progress)' : ' (finished ' . esc_html( wp_date( 'j M Y H:i', $s['finished'] ) ) . ')';
	echo '</p>';
	if ( ! empty( $s['errors'] ) ) {
		echo '<h2>Problems</h2><ul>';
		foreach ( $s['errors'] as $e ) {
			echo '<li>' . esc_html( $e ) . '</li>';
		}
		echo '</ul>';
	}
	echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '"><input type="hidden" name="action" value="sng_kit_import">';
	wp_nonce_field( 'sng_kit_import' );
	submit_button( 'Re-run product import' );
	echo '</form><p>Re-running updates names, prices and descriptions of products with a matching SKU and adds any that are missing. Photos already set are kept.</p></div>';
}

require dirname( SNG_KIT_FILE ) . '/includes/home.php';

/* ------------------------------------------------------------------ */
/* Attach newly bundled photos to products that still have none        */
/* ------------------------------------------------------------------ */

add_action( 'init', function () {
	if ( get_option( 'sng_kit_photos' ) === SNG_KIT_VERSION || ! function_exists( 'wc_get_product_id_by_sku' ) ) {
		return;
	}
	if ( get_transient( 'sng_kit_photos_lock' ) ) {
		return;
	}
	set_transient( 'sng_kit_photos_lock', 1, 120 );
	// Products whose details changed in this version: refresh them (and create new ones).
	$refresh = array( 'SNG-CH-RP', 'SNG-MCL', 'SNG-ZCL', 'SNG-HNG', 'SNG-BP', 'SNG-SP-MC4', 'SNG-ACDB-1P', 'SNG-ACDB-3P', 'SNG-DCDB-11', 'SNG-DCDB-22', 'SNG-DCDB-21', 'SNG-DCDB-31' );
	foreach ( sng_catalog() as $p ) {
		if ( in_array( $p['sku'], $refresh, true ) ) {
			try {
				sng_import_one( $p );
			} catch ( \Throwable $e ) {
				error_log( 'SunNext kit refresh ' . $p['sku'] . ': ' . $e->getMessage() ); // phpcs:ignore
			}
		}
	}
	delete_transient( 'sng_home_ids' );
	sng_media_files();
	foreach ( sng_catalog() as $p ) {
		if ( empty( $p['images'][0] ) ) {
			continue;
		}
		$id = wc_get_product_id_by_sku( $p['sku'] );
		$product = $id ? wc_get_product( $id ) : null;
		if ( ! $product || $product->get_image_id() ) {
			continue;
		}
		try {
			$att = sng_attach( $p['images'][0], $p['name'] );
			if ( $att ) {
				$product->set_image_id( $att );
				$product->save();
			}
		} catch ( \Throwable $e ) {
			error_log( 'SunNext kit photo ' . $p['sku'] . ': ' . $e->getMessage() ); // phpcs:ignore
		}
	}
	update_option( 'sng_kit_photos', SNG_KIT_VERSION, false );
	delete_transient( 'sng_kit_photos_lock' );
	if ( function_exists( 'sng_purge_cache' ) ) {
		sng_purge_cache();
	}
}, 30 );

/** Copies the certificates (PDF and image) into the media library once each. */
function sng_media_files() {
	$dir   = dirname( SNG_KIT_FILE );
	$files = array(
		'docs/sunnext-gen-llp-iso-9001-2015.pdf'   => 'ISO 9001:2015 certificate, SunNext Gen LLP (305026070620Q)',
		'docs/sunnext-gen-llp-iso-14001-2015.pdf'  => 'ISO 14001:2015 certificate, SunNext Gen LLP (305026070621E)',
		'docs/sunnext-gen-llp-iso-45001-2018.pdf'  => 'ISO 45001:2018 certificate, SunNext Gen LLP (305026070622HS)',
		'images/iso-9001-1200.webp'                => 'ISO 9001:2015 certificate, SunNext Gen LLP',
		'images/iso-14001-1200.webp'               => 'ISO 14001:2015 certificate, SunNext Gen LLP',
		'images/iso-45001-1200.webp'               => 'ISO 45001:2018 certificate, SunNext Gen LLP',
	);
	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/media.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';
	foreach ( $files as $rel => $title ) {
		$file = basename( $rel );
		$src  = $dir . '/' . $rel;
		if ( ! file_exists( $src ) || get_posts( array( 'post_type' => 'attachment', 'post_status' => 'any', 'meta_key' => '_sng_kit_file', 'meta_value' => $file, 'fields' => 'ids', 'numberposts' => 1 ) ) ) {
			continue;
		}
		$tmp = wp_tempnam( $file );
		copy( $src, $tmp );
		$id = media_handle_sideload( array( 'name' => $file, 'tmp_name' => $tmp ), 0, $title );
		if ( is_wp_error( $id ) ) {
			@unlink( $tmp ); // phpcs:ignore
			continue;
		}
		update_post_meta( $id, '_sng_kit_file', $file );
		if ( 'webp' === pathinfo( $file, PATHINFO_EXTENSION ) ) {
			update_post_meta( $id, '_wp_attachment_image_alt', $title );
		}
	}
}
