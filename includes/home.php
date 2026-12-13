<?php
/**
 * SunNext Site Kit: the new home page.
 *
 * Replaces the Elementor home page with a fast, hand-built one while keeping
 * the theme's header and footer. Turned on with the "New home page" switch
 * under Tools > SunNext Site Kit (on preview copies it is on by default).
 */

defined( 'ABSPATH' ) || exit;

/** Whether the new home page is shown. */
function sng_home_enabled() {
	$default = 'on'; // set option sng_kit_home to 'off' to restore the Elementor home page
	return get_option( 'sng_kit_home', $default ) === 'on';
}

add_filter( 'template_include', function ( $template ) {
	if ( is_front_page() && ! is_paged() && sng_home_enabled() && function_exists( 'wc_get_products' ) ) {
		return dirname( SNG_KIT_FILE ) . '/includes/home-template.php';
	}
	return $template;
}, 99 );

add_action( 'wp_head', function () {
	if ( ! is_front_page() || ! sng_home_enabled() ) {
		return;
	}
	$css = file_get_contents( dirname( SNG_KIT_FILE ) . '/assets/home.css' );
	if ( $css ) {
		echo "<style id=\"sng-home-css\">\n" . $css . "\n</style>\n"; // phpcs:ignore WordPress.Security.EscapeOutput -- our own static file
	}
	echo '<link rel="preload" as="image" href="' . sng_img( 'bhadla-solar-park-1600.webp' ) . '" fetchpriority="high">' . "\n";
	echo '<script type="application/ld+json">' . wp_json_encode( sng_home_faq_schema() ) . "</script>\n";
}, 1000 );

add_filter( 'body_class', function ( $classes ) {
	if ( is_front_page() && sng_home_enabled() ) {
		$classes[] = 'sng-home';
	}
	return $classes;
} );

/* ------------------------------------------------------------------ */
/* Data                                                                 */
/* ------------------------------------------------------------------ */

/** All published products, cached for an hour. */
function sng_home_products() {
	$ids = get_transient( 'sng_home_ids' );
	if ( ! is_array( $ids ) ) {
		$ids = wc_get_products( array( 'status' => 'publish', 'limit' => -1, 'return' => 'ids', 'orderby' => 'menu_order', 'order' => 'ASC' ) );
		set_transient( 'sng_home_ids', $ids, HOUR_IN_SECONDS );
	}
	// Leave out placeholder or test items (for example "Product 1") on the home page.
	return array_values( array_filter( array_map( 'wc_get_product', $ids ), function ( $p ) {
		return $p && ! preg_match( '/^product\s*\d*$/i', trim( $p->get_name() ) );
	} ) );
}
add_action( 'woocommerce_update_product', function () {
	delete_transient( 'sng_home_ids' );
} );

function sng_home_shop_url() {
	return function_exists( 'wc_get_page_permalink' ) ? wc_get_page_permalink( 'shop' ) : home_url( '/shop/' );
}

function sng_home_wa( $text ) {
	return 'https://wa.me/' . sng_biz()['whatsapp'] . '?text=' . rawurlencode( $text );
}

/** A product card. */
function sng_home_card( $p ) {
	$img   = $p->get_image_id() ? wp_get_attachment_image( $p->get_image_id(), 'woocommerce_thumbnail', false, array( 'loading' => 'lazy', 'alt' => $p->get_name() ) )
		: '<img src="' . sng_img( 'photo-soon.svg' ) . '" alt="" loading="lazy" width="480" height="360">';
	$cat   = wc_get_product_category_list( $p->get_id(), ', ' );
	$cat   = $cat ? wp_strip_all_tags( explode( ',', $cat )[0] ) : '';
	$price = $p->get_price() !== ''
		? '<span class="sh-price">' . wc_price( $p->get_price() ) . ' <small>+ GST</small></span>'
		: '<span class="sh-price sh-por">Price on request</span>';
	$cta   = $p->get_price() !== '' && $p->is_purchasable()
		? '<a class="sh-btn sh-btn-sm add_to_cart_button ajax_add_to_cart" href="' . esc_url( $p->add_to_cart_url() ) . '" data-product_id="' . (int) $p->get_id() . '" data-quantity="1" rel="nofollow" aria-label="' . esc_attr( 'Add ' . $p->get_name() . ' to cart' ) . '">Add to cart</a>'
		: '<a class="sh-btn sh-btn-sm sh-btn-wa" href="' . esc_url( sng_enquiry_url( $p ) ) . '" target="_blank" rel="noopener">Ask price</a>';
	return '<article class="sh-card"><a class="sh-card-img" href="' . esc_url( $p->get_permalink() ) . '">' . $img . '</a>'
		. '<div class="sh-card-body"><span class="sh-card-cat">' . esc_html( $cat ) . '</span>'
		. '<h3><a href="' . esc_url( $p->get_permalink() ) . '">' . esc_html( $p->get_name() ) . '</a></h3>'
		. '<div class="sh-card-foot">' . $price . $cta . '</div></div></article>';
}

function sng_home_faqs() {
	$b = sng_biz();
	return array(
		array( 'Do you give a GST invoice?', 'Yes. Every order is billed by ' . $b['name'] . ' with a GST invoice (GSTIN ' . $b['gstin'] . '), so registered buyers can claim input tax credit. Prices on the site are shown before 18% GST.' ),
		array( 'Why do many products say "Price on request"?', 'Structures, earthing and lightning protection parts are priced by size, material and quantity, and rates move with steel and copper prices. Send us your size and quantity on WhatsApp and we reply with a written quote.' ),
		array( 'Do you supply in bulk for EPC projects?', 'Yes. Most of our work is bulk supply to EPC companies, installers, contractors and dealers. Send your BOQ or drawing and we quote the full list on one GST invoice.' ),
		array( 'Where do you deliver?', 'We dispatch from Hisar, Haryana to sites across India by road transport. Freight depends on weight and destination and is shown on your quote.' ),
		array( 'Can I pay online?', 'Products with a price shown can be bought online with Razorpay (UPI, cards and net banking). For quoted orders we share payment details with the GST invoice.' ),
		array( 'Do you also install solar plants?', 'Yes. Along with supply we take on residential, commercial and industrial solar installation and panel cleaning work.' ),
	);
}

function sng_home_faq_schema() {
	$items = array();
	foreach ( sng_home_faqs() as $f ) {
		$items[] = array( '@type' => 'Question', 'name' => $f[0], 'acceptedAnswer' => array( '@type' => 'Answer', 'text' => $f[1] ) );
	}
	return array( '@context' => 'https://schema.org', '@type' => 'FAQPage', 'mainEntity' => $items );
}

/** Small inline icons (stroke icons, no icon font needed). */
function sng_icon( $name ) {
	$p = array(
		'shield'  => '<path d="M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/>',
		'invoice' => '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
		'truck'   => '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
		'layers'  => '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
		'bolt'    => '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
		'chat'    => '<path d="M4 5h16v11H8l-4 4V5Z"/><path d="M8 9h8M8 12h5"/>',
		'search'  => '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
		'arrow'   => '<path d="M5 12h14M13 6l6 6-6 6"/>',
		'phone'   => '<path d="M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2Z"/>',
		'pin'     => '<path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="9" r="2.5"/>',
		'file'    => '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
		'check'   => '<path d="m5 12 4 4 10-10"/>',
	);
	return '<svg class="sh-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' . ( isset( $p[ $name ] ) ? $p[ $name ] : '' ) . '</svg>';
}

/** Unsplash photo, shown from Unsplash's servers as its terms ask, with the photographer credited. */
function sng_unsplash( $raw, $alt, $w = 900, $ar = '4:3' ) {
	$u = function ( $x ) use ( $raw, $ar ) {
		return esc_url( $raw . '&w=' . $x . '&q=70&fm=webp&fit=crop&ar=' . $ar );
	};
	return '<img src="' . $u( $w ) . '" srcset="' . $u( 480 ) . ' 480w, ' . $u( 900 ) . ' 900w, ' . $u( 1400 ) . ' 1400w" sizes="(max-width:800px) 100vw, 33vw" alt="' . esc_attr( $alt ) . '" loading="lazy" decoding="async">';
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

function sng_home_render() {
	$b        = sng_biz();
	$all      = sng_home_products();
	$count    = count( $all );
	$priced   = array_values( array_filter( $all, function ( $p ) {
		return $p->get_price() !== '' && $p->is_purchasable() && $p->get_sku() !== '';
	} ) );
	$shop     = sng_home_shop_url();
	$earth    = get_term_by( 'slug', 'earthing-and-protection', 'product_cat' );
	$earthing = $earth ? array_slice( array_values( array_filter( $all, function ( $p ) use ( $earth ) {
		return in_array( $earth->term_id, $p->get_category_ids(), true ) && $p->get_image_id();
	} ) ), 0, 8 ) : array();
	$terms    = get_terms( array( 'taxonomy' => 'product_cat', 'hide_empty' => true, 'parent' => 0 ) );
	$terms    = is_wp_error( $terms ) ? array() : array_filter( $terms, function ( $t ) {
		return $t->slug !== 'uncategorized';
	} );
	usort( $terms, function ( $a, $c ) {
		return $c->count - $a->count;
	} );
	$hero_imgs = array_slice( array_values( array_filter( $all, function ( $p ) {
		return $p->get_image_id();
	} ) ), 0, 40 );
	$pick      = array();
	foreach ( array( 'SNG-LA-ESE', 'SNG-EE-CB', 'SNG-ACC', 'SNG-DCDB-11' ) as $sku ) {
		foreach ( $hero_imgs as $p ) {
			if ( $p->get_sku() === $sku ) {
				$pick[] = $p;
			}
		}
	}
	if ( count( $pick ) < 4 ) {
		$pick = array_slice( $hero_imgs, 0, 4 );
	}
	$quote = sng_home_wa( 'Hello SunNext Gen, I need a quote. My BOQ / list: ' );
	ob_start();
	?>
<main id="sng-home" class="sh">

<section class="sh-hero">
	<img class="sh-hero-bg" src="<?php echo sng_img( 'bhadla-solar-park-1600.webp' ); ?>" srcset="<?php echo sng_img( 'bhadla-solar-park-800.webp' ); ?> 800w, <?php echo sng_img( 'bhadla-solar-park-1600.webp' ); ?> 1600w" sizes="100vw" alt="Aerial view of a solar plant at Bhadla Solar Park, Rajasthan" width="1600" height="900" fetchpriority="high">
	<div class="sh-wrap sh-hero-grid">
		<div class="sh-hero-copy">
			<span class="sh-pill"><?php echo sng_icon( 'bolt' ); ?> Manufacturer and supplier &middot; Hisar, Haryana</span>
			<h1>Solar structures and balance-of-system, <em>engineered for Indian sites.</em></h1>
			<p class="sh-hero-lead">SunNext Gen LLP makes and supplies mounting structures, ACDB and DCDB, cables, earthing and lightning protection for rooftop, commercial and utility solar, and installs and maintains solar plants for homes and businesses.</p>
			<div class="sh-hero-ctas">
				<a class="sh-btn sh-btn-gold" href="#sh-range">Explore our product range <?php echo sng_icon( 'arrow' ); ?></a>
				<a class="sh-btn sh-btn-ghost" href="<?php echo esc_url( $quote ); ?>" target="_blank" rel="noopener"><?php echo sng_icon( 'chat' ); ?> Get a quote</a>
			</div>
			<ul class="sh-facts">
				<li><b><?php echo (int) $count; ?>+</b><span>products in our range</span></li>
				<li><b>ISO</b><span>9001, 14001 &amp; 45001 certified</span></li>
				<li><b>MSME</b><span>Udyam registered</span></li>
				<li><b>GST</b><span>invoice on every order</span></li>
			</ul>
		</div>
		<div class="sh-hero-board" aria-hidden="true">
			<?php foreach ( $pick as $i => $p ) : ?>
				<a class="sh-tile sh-tile-<?php echo (int) $i; ?>" href="<?php echo esc_url( $p->get_permalink() ); ?>" tabindex="-1">
					<?php echo wp_get_attachment_image( $p->get_image_id(), 'woocommerce_thumbnail', false, array( 'alt' => '', 'loading' => 'eager' ) ); ?>
					<span><?php echo esc_html( $p->get_name() ); ?></span>
				</a>
			<?php endforeach; ?>
		</div>
	</div>
	<span class="sh-credit">Photo: Sarvajanik Puralekh, Wikimedia Commons, CC BY-SA 2.0</span>
</section>

<div class="sh-marquee" aria-label="Why buy from SunNext Gen">
	<div class="sh-marquee-track">
		<?php for ( $r = 0; $r < 2; $r++ ) : ?>
			<ul<?php echo $r ? ' aria-hidden="true"' : ''; ?>>
				<li><?php echo sng_icon( 'check' ); ?>ISO 9001, 14001 &amp; 45001 certified</li>
				<li><?php echo sng_icon( 'check' ); ?>MSME (Udyam) registered</li>
				<li><?php echo sng_icon( 'check' ); ?>Startup India (DPIIT) recognised</li>
				<li><?php echo sng_icon( 'check' ); ?>BNI member, Pragati chapter</li>
				<li><?php echo sng_icon( 'check' ); ?>Hot-dip galvanised &amp; copper-bonded parts</li>
				<li><?php echo sng_icon( 'check' ); ?>Dispatch across India</li>
				<li><?php echo sng_icon( 'check' ); ?>Secure online payment with Razorpay</li>
			</ul>
		<?php endfor; ?>
	</div>
</div>









<section class="sh-sec sh-about">
	<div class="sh-wrap sh-about-grid">
		<div>
			<span class="sh-eyebrow">About SunNext Gen</span>
			<h2>A Hisar company building the parts that hold solar together</h2>
			<p>SunNext Gen LLP manufactures, trades and supplies solar structures and balance-of-system parts in bulk for EPC companies, installers, contractors, dealers, distributors and project buyers. Alongside supply, our team installs residential, commercial and industrial solar plants and runs panel-cleaning visits.</p>
			<p>We are certified to ISO 9001:2015 (quality), ISO 14001:2015 (environment) and ISO 45001:2018 (occupational health and safety), MSME (Udyam) registered, recognised by Startup India (DPIIT) and members of BNI, Pragati chapter.</p>
			<figure class="sh-founder">
				<img src="<?php echo esc_url( plugins_url( 'images/founder-320.webp', SNG_KIT_FILE ) ); ?>" width="160" height="200" loading="lazy" decoding="async" alt="Neeraj Gupta, Director of SunNext Gen LLP">
				<figcaption>
					<blockquote>&ldquo;A successful business is built by understanding the people and industry we work with, and by doing our work with honesty and responsibility.&rdquo;</blockquote>
					<b>Neeraj Gupta</b><span>Director, SunNext Gen LLP</span>
					<a class="sh-link" href="<?php echo esc_url( home_url( '/about-us/' ) ); ?>">Our story and founder&rsquo;s message <?php echo sng_icon( 'arrow' ); ?></a>
				</figcaption>
			</figure>
		</div>
		<ul class="sh-about-cards">
			<li><?php echo sng_icon( 'layers' ); ?><b>Products</b><span><?php echo (int) $count; ?>+ items across structures, boxes, cables, earthing, lightning protection and fasteners</span></li>
			<li><?php echo sng_icon( 'bolt' ); ?><b>Services</b><span>Rooftop, commercial and industrial installation, and panel cleaning</span></li>
			<li><?php echo sng_icon( 'truck' ); ?><b>Supply</b><span>Bulk orders dispatched from Hisar to sites across India</span></li>
			<li><?php echo sng_icon( 'invoice' ); ?><b>Compliance</b><span>GST invoice on every order, GSTIN <?php echo esc_html( $b['gstin'] ); ?></span></li>
		</ul>
	</div>
</section>
<section class="sh-sec sh-main" id="sh-main">
	<div class="sh-wrap">
		<div class="sh-head">
			<div><span class="sh-eyebrow">Our main products</span><h2>Structure, connectors and boxes, in bulk</h2><p class="sh-sub">The parts we supply most, with the specifications buyers ask for. Sizes and lengths can be customised on bulk orders.</p></div>
			<a class="sh-link" href="<?php echo esc_url( sng_home_wa( 'Hello SunNext Gen, I need a bulk rate for: ' ) ); ?>" target="_blank" rel="noopener">Ask for a bulk rate <?php echo sng_icon( 'arrow' ); ?></a>
		</div>
		<div class="sh-main-grid">
		<?php
		$main = array(
			array( 'SNG-CH-RP', 'Rafter and purlin channel', array( 'C or U section, 2 mm thick', 'Apollo make', '21 ft and 24 ft lengths', 'Custom length and size on bulk orders' ) ),
			array( 'SNG-MCL', 'Mid and end clamps', array( 'Mid clamp, 3 mm thick', 'End (Z) clamp, 3 mm thick', 'For 30–40 mm panel frames' ), 'SNG-ZCL' ),
			array( 'SNG-HNG', 'Degree hanger', array( '3 mm thick', 'Joins rafter to leg', 'Tilt angle to order' ) ),
			array( 'SNG-BP', 'Base plate', array( 'C and U type', '2.5 mm thick standard', '5 mm thick on order' ) ),
			array( 'SNG-SP-MC4', 'MC4 connectors', array( 'Micotek or WorldSunlight', '30 A, 1000 V DC, T2 to T5 types', '50 A, 1500 V DC available' ) ),
			array( 'SNG-DCDB-11', 'ACDB and DCDB', array( 'Micotek or Havells make', 'ACDB single and three phase', 'DCDB 1-in 1-out, 2-in 2-out, 2-in 1-out, 3-in 1-out', '600 V and 1000 V DC, 32 A', 'DC fuse or DC MCB' ), 'SNG-ACDB-1P' ),
		);
		foreach ( $main as $m ) :
			$pid  = wc_get_product_id_by_sku( $m[0] );
			$prod = $pid ? wc_get_product( $pid ) : null;
			$img  = $prod && $prod->get_image_id() ? wp_get_attachment_image( $prod->get_image_id(), 'woocommerce_thumbnail', false, array( 'loading' => 'lazy', 'alt' => $m[1] ) ) : '';
			if ( ! $img && ! empty( $m[3] ) ) {
				$alt = wc_get_product_id_by_sku( $m[3] );
				$ap  = $alt ? wc_get_product( $alt ) : null;
				$img = $ap && $ap->get_image_id() ? wp_get_attachment_image( $ap->get_image_id(), 'woocommerce_thumbnail', false, array( 'loading' => 'lazy', 'alt' => $m[1] ) ) : '';
			}
			$url = $prod ? get_permalink( $pid ) : sng_home_shop_url();
			?>
			<article class="sh-main-card">
				<a class="sh-main-img" href="<?php echo esc_url( $url ); ?>"><?php echo $img ? $img : '<img src="' . esc_url( plugins_url( 'images/photo-soon.svg', SNG_KIT_FILE ) ) . '" alt="" loading="lazy" width="120" height="120">'; // phpcs:ignore ?></a>
				<div>
					<h3><a href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( $m[1] ); ?></a></h3>
					<ul><?php foreach ( $m[2] as $spec ) : ?><li><?php echo sng_icon( 'check' ); ?><?php echo esc_html( $spec ); ?></li><?php endforeach; ?></ul>
					<a class="sh-main-wa" href="<?php echo esc_url( sng_home_wa( 'Hello SunNext Gen, please share your bulk rate for ' . $m[1] . '.' ) ); ?>" target="_blank" rel="noopener"><?php echo sng_icon( 'chat' ); ?>Get bulk rate</a>
				</div>
			</article>
		<?php endforeach; ?>
		</div>
	</div>
</section>
<?php if ( $terms ) : ?>
<section class="sh-sec sh-sec-cream" id="sh-range">
	<div class="sh-wrap">
		<div class="sh-head">
			<div><span class="sh-eyebrow">Our product range</span><h2>What we make and supply</h2><p class="sh-sub">Seven product families cover the full balance of system, from the column in the ground to the arrester on the roof.</p></div>
			<a class="sh-link" href="<?php echo esc_url( $shop ); ?>">Browse the full catalogue <?php echo sng_icon( 'arrow' ); ?></a>
		</div>
		<div class="sh-range">
			<?php $texts = sng_category_texts();
			foreach ( $terms as $t ) :
				$thumb = (int) get_term_meta( $t->term_id, 'thumbnail_id', true );
				$name  = html_entity_decode( $t->name );
				$desc  = trim( wp_strip_all_tags( $t->description ) );
				if ( $desc === '' && isset( $texts[ $name ] ) ) {
					$desc = $texts[ $name ];
				}
				$items = array();
				foreach ( $all as $p ) {
					if ( in_array( $t->term_id, $p->get_category_ids(), true ) && count( $items ) < 5 ) {
						$items[] = $p;
					}
				} ?>
				<article class="sh-fam">
					<a class="sh-fam-img" href="<?php echo esc_url( get_term_link( $t ) ); ?>"><?php echo $thumb ? wp_get_attachment_image( $thumb, 'woocommerce_thumbnail', false, array( 'loading' => 'lazy', 'alt' => '' ) ) : ''; ?></a>
					<div class="sh-fam-body">
						<h3><a href="<?php echo esc_url( get_term_link( $t ) ); ?>"><?php echo esc_html( $name ); ?></a></h3>
						<p><?php echo esc_html( $desc ); ?></p>
						<ul><?php foreach ( $items as $p ) : ?><li><a href="<?php echo esc_url( $p->get_permalink() ); ?>"><?php echo esc_html( $p->get_name() ); ?></a></li><?php endforeach; ?></ul>
						<a class="sh-fam-more" href="<?php echo esc_url( get_term_link( $t ) ); ?>">View all <?php echo esc_html( $t->name ); ?> <?php echo sng_icon( 'arrow' ); ?></a>
					</div>
				</article>
			<?php endforeach; ?>
		</div>
	</div>
</section>
<?php endif; ?>
<section class="sh-sec sh-dark">
	<div class="sh-wrap sh-split">
		<div class="sh-split-copy">
			<span class="sh-eyebrow sh-eyebrow-gold">Earthing &amp; lightning protection</span>
			<h2>Protect the plant before the monsoon does the testing</h2>
			<p>Copper-bonded and GI electrodes, rods, plates and strips, backfill compound, pit covers, ESE and conventional lightning arresters, sized to your soil and structure.</p>
			<ul class="sh-ticks">
				<li><?php echo sng_icon( 'check' ); ?>GI, copper-bonded and pure copper options</li>
				<li><?php echo sng_icon( 'check' ); ?>Complete kits: electrode, compound, pit cover, strip</li>
				<li><?php echo sng_icon( 'check' ); ?>Rates on request by size and quantity</li>
			</ul>
			<div class="sh-hero-ctas">
				<a class="sh-btn sh-btn-gold" href="<?php echo esc_url( $earth ? get_term_link( $earth ) : $shop ); ?>">See earthing range <?php echo sng_icon( 'arrow' ); ?></a>
				<a class="sh-btn sh-btn-ghost" href="<?php echo esc_url( sng_home_wa( 'Hello SunNext Gen, I need earthing / lightning protection for: ' ) ); ?>" target="_blank" rel="noopener">Ask an expert</a>
			</div>
		</div>
		<div class="sh-mini-grid">
			<?php foreach ( $earthing as $p ) : ?>
				<a class="sh-mini" href="<?php echo esc_url( $p->get_permalink() ); ?>"><?php echo wp_get_attachment_image( $p->get_image_id(), 'woocommerce_thumbnail', false, array( 'loading' => 'lazy', 'alt' => '' ) ); ?><span><?php echo esc_html( $p->get_name() ); ?></span></a>
			<?php endforeach; ?>
		</div>
	</div>
</section>
<section class="sh-sec">
	<div class="sh-wrap">
		<div class="sh-head sh-head-c"><div><span class="sh-eyebrow">Materials and quality</span><h2>Specified for 25 years outdoors</h2></div></div>
		<div class="sh-why">
			<div><?php echo sng_icon( 'layers' ); ?><b>Hot-dip galvanised steel</b><p>HDG and pre-galvanised structure members and fasteners that resist corrosion on rooftops and open fields.</p></div>
			<div><?php echo sng_icon( 'bolt' ); ?><b>Copper-bonded earthing</b><p>Copper-bonded, GI and pure copper electrodes, plates and strips with backfill compound for low earth resistance.</p></div>
			<div><?php echo sng_icon( 'shield' ); ?><b>Protected switchgear</b><p>ACDB and DCDB built with MCBs, SPDs and fuses in weatherproof enclosures for safe isolation.</p></div>
			<div><?php echo sng_icon( 'check' ); ?><b>Certified processes</b><p>Quality, environment and health-and-safety systems certified to ISO 9001, ISO 14001 and ISO 45001.</p></div>
		</div>
	</div>
</section>
<section class="sh-sec sh-sec-cream">
	<div class="sh-wrap">
		<div class="sh-head"><div><span class="sh-eyebrow">Services</span><h2>Installation and maintenance by our own team</h2><p class="sh-sub">Beyond supply, we design, install and maintain solar plants, using the same parts we sell.</p></div><a class="sh-link" href="<?php echo esc_url( home_url( '/contact/' ) ); ?>">Book a site visit <?php echo sng_icon( 'arrow' ); ?></a></div>
		<div class="sh-stories">
			<a class="sh-story" href="<?php echo esc_url( home_url( '/residential-solar-installation/' ) ); ?>">
				<img src="<?php echo sng_img( 'rooftops-mehsana-800.webp' ); ?>" srcset="<?php echo sng_img( 'rooftops-mehsana-800.webp' ); ?> 800w, <?php echo sng_img( 'rooftops-mehsana-1600.webp' ); ?> 1600w" sizes="(max-width:800px) 100vw, 33vw" alt="Rooftop solar panels on homes in Mehsana, Gujarat" loading="lazy" width="800" height="386">
				<span class="sh-story-txt"><span class="sh-tag">Residential &middot; 1 to 10 kW</span><b>Home rooftop installation</b><small>PM Surya Ghar ready systems with structure, DCDB, earthing and paperwork</small></span>
				<span class="sh-credit">Photo: Nizil Shah, Wikimedia Commons, CC BY-SA 4.0</span>
			</a>
			<a class="sh-story" href="<?php echo esc_url( home_url( '/commercial-solar-installation/' ) ); ?>">
				<?php echo sng_unsplash( 'https://images.unsplash.com/photo-1793028033309-0ffa7478c92f?ixlib=rb-4.1.0', 'Rooftop solar panels on a school building in Mumbai' ); ?>
				<span class="sh-story-txt"><span class="sh-tag">Commercial</span><b>Shops, offices, schools, hospitals</b><small>Elevated structures, ACDB, cable trays and lightning protection</small></span>
				<span class="sh-credit">Photo: Zoshua Colah / Unsplash</span>
			</a>
			<a class="sh-story" href="<?php echo esc_url( home_url( '/industrial-solar-installation/' ) ); ?>">
				<?php echo sng_unsplash( 'https://images.unsplash.com/photo-1711884272371-cd61f372e2cb?ixlib=rb-4.1.0', 'Solar mounting structures being erected at a ground-mounted plant in India' ); ?>
				<span class="sh-story-txt"><span class="sh-tag">Industrial &amp; ground-mount</span><b>Factory roofs and solar parks</b><small>Bulk structures, fasteners and earthing on one invoice</small></span>
				<span class="sh-credit">Photo: Vignesh K / Unsplash</span>
			</a>
			<a class="sh-story" href="<?php echo esc_url( home_url( '/solar-panel-cleaning/' ) ); ?>">
				<?php echo sng_unsplash( 'https://images.unsplash.com/photo-1719848576338-9516ba7ccd8b?ixlib=rb-4.1.0', 'Technician in a hard hat working on solar panels' ); ?>
				<span class="sh-story-txt"><span class="sh-tag">Maintenance</span><b>Panel cleaning and checks</b><small>Scheduled cleaning visits to keep generation up</small></span>
				<span class="sh-credit">Photo: Siwawut Phoophinyo / Unsplash</span>
			</a>
		</div>
	</div>
</section>
<section class="sh-sec">
	<div class="sh-wrap">
		<div class="sh-head sh-head-c"><div><span class="sh-eyebrow">How we work</span><h2>From enquiry to dispatch in four steps</h2></div></div>
		<ol class="sh-steps">
			<li><span class="sh-step-ico"><?php echo sng_icon( 'file' ); ?></span><b>Send your list</b><p>Share a BOQ, drawing or simple list on WhatsApp, email or the contact form.</p></li>
			<li><span class="sh-step-ico"><?php echo sng_icon( 'invoice' ); ?></span><b>Get a written quote</b><p>Item-wise rates with GST and freight, so you can compare like for like.</p></li>
			<li><span class="sh-step-ico"><?php echo sng_icon( 'shield' ); ?></span><b>Confirm and pay</b><p>Pay online or by bank transfer against our GST invoice.</p></li>
			<li><span class="sh-step-ico"><?php echo sng_icon( 'truck' ); ?></span><b>Dispatch to site</b><p>Packed and sent from Hisar, Haryana to your site anywhere in India.</p></li>
		</ol>
	</div>
</section>
<?php if ( $priced ) : ?>
<section class="sh-sec sh-sec-cream sh-shop">
	<div class="sh-wrap">
		<div class="sh-head">
			<div><span class="sh-eyebrow">Buy online today</span><h2>Buy online: ready-priced items</h2><form class="sh-search" role="search" method="get" action="<?php echo esc_url( home_url( '/' ) ); ?>"><label class="screen-reader-text" for="sh-q">Search products</label><?php echo sng_icon( 'search' ); ?><input id="sh-q" type="search" name="s" placeholder="Search products: earthing rod, DCDB, MC4…" autocomplete="off"><input type="hidden" name="post_type" value="product"><button type="submit" class="sh-btn">Search</button></form><p class="sh-sub">These items have a fixed price. Add them to the cart and check out with Razorpay; prices exclude 18% GST.</p></div>
			<div class="sh-arrows"><button type="button" class="sh-arrow" data-dir="-1" aria-label="Scroll back"><?php echo sng_icon( 'arrow' ); ?></button><button type="button" class="sh-arrow" data-dir="1" aria-label="Scroll forward"><?php echo sng_icon( 'arrow' ); ?></button></div>
		</div>
		<div class="sh-rail" tabindex="0" aria-label="Products you can buy online">
			<?php foreach ( $priced as $p ) { echo sng_home_card( $p ); } // phpcs:ignore WordPress.Security.EscapeOutput ?>
		</div>
	</div>
</section>
<?php endif; ?>
<?php echo sng_certificates(); // phpcs:ignore WordPress.Security.EscapeOutput ?>
<section class="sh-sec sh-sec-cream">
	<div class="sh-wrap sh-faq-wrap">
		<div><span class="sh-eyebrow">Questions</span><h2>Good to know before you order</h2><p class="sh-sub">Anything else? Call <a href="tel:<?php echo esc_attr( $b['tel'] ); ?>"><?php echo esc_html( $b['phone'] ); ?></a> or message us on WhatsApp.</p></div>
		<div class="sh-faq">
			<?php foreach ( sng_home_faqs() as $i => $f ) : ?>
				<details<?php echo $i === 0 ? ' open' : ''; ?>><summary><?php echo esc_html( $f[0] ); ?></summary><p><?php echo esc_html( $f[1] ); ?></p></details>
			<?php endforeach; ?>
		</div>
	</div>
</section>

<section class="sh-cta">
	<div class="sh-wrap sh-cta-grid">
		<div>
			<h2>Have a BOQ? Get a quote today.</h2>
			<p>Send your list and site location. We reply with item-wise rates, GST and freight.</p>
			<div class="sh-hero-ctas">
				<a class="sh-btn sh-btn-gold" href="<?php echo esc_url( $quote ); ?>" target="_blank" rel="noopener"><?php echo sng_icon( 'chat' ); ?> WhatsApp your BOQ</a>
				<a class="sh-btn sh-btn-ghost" href="tel:<?php echo esc_attr( $b['tel'] ); ?>"><?php echo sng_icon( 'phone' ); ?> <?php echo esc_html( $b['phone'] ); ?></a>
			</div>
		</div>
		<address class="sh-card-addr">
			<b><?php echo esc_html( $b['name'] ); ?></b>
			<span><?php echo sng_icon( 'pin' ); ?><?php echo esc_html( $b['address'] ); ?></span>
			<span><?php echo sng_icon( 'invoice' ); ?>GSTIN <?php echo esc_html( $b['gstin'] ); ?></span>
			<a href="mailto:<?php echo esc_attr( $b['email'] ); ?>"><?php echo esc_html( $b['email'] ); ?></a>
			<a class="sh-link" href="<?php echo esc_url( $b['maps'] ); ?>" target="_blank" rel="noopener">Get directions <?php echo sng_icon( 'arrow' ); ?></a>
		</address>
	</div>
</section>

</main>
<script>
(function(){var r=document.querySelector('.sh-rail');if(!r)return;document.querySelectorAll('.sh-arrow').forEach(function(b){b.addEventListener('click',function(){r.scrollBy({left:(+b.dataset.dir)*r.clientWidth*.8,behavior:'smooth'});});});})();
</script>
	<?php
	return ob_get_clean();
}
