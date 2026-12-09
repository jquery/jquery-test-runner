( function() {
	"use strict";

	// Get the report ID from the URL.
	var match = location.search.match( /reportId=([^&]+)/ );
	if ( !match ) {
		return;
	}
	var id = match[ 1 ];

	// Adopted from https://github.com/douglascrockford/JSON-js
	// Support: IE 11+
	// Using the replacer argument of JSON.stringify in IE has issues
	// TODO: Replace this with a circular replacer + JSON.stringify + WeakSet
	function decycle( object ) {
		var objects = [];

		// The derez function recurses through the object, producing the deep copy.
		function derez( value ) {
			if (
				typeof value === "object" &&
				value !== null &&
				!( value instanceof Boolean ) &&
				!( value instanceof Date ) &&
				!( value instanceof Number ) &&
				!( value instanceof RegExp ) &&
				!( value instanceof String )
			) {

				// Return a string early for elements
				if ( value.nodeType ) {
					return value.toString();
				}

				if ( objects.indexOf( value ) > -1 ) {
					return;
				}

				objects.push( value );

				if ( Array.isArray( value ) ) {

					// If it is an array, replicate the array.
					return value.map( derez );
				} else {

					// If it is an object, replicate the object.
					var nu = Object.create( null );
					Object.keys( value ).forEach( function( name ) {
						nu[ name ] = derez( value[ name ] );
					} );
					return nu;
				}
			}

			// Serialize Symbols as string representations so they are
			// sent over the wire after being stringified.
			if ( typeof value === "symbol" ) {

				// We can describe unique symbols, but their identity
				// is lost (e.g., `Symbol() !== Symbol()`)
				var ctor = Symbol.keyFor( value ) !== undefined ? "Symbol.for" : "Symbol";
				return ctor + "(" + JSON.stringify( value.description ) + ")";
			}

			return value;
		}
		return derez( object );
	}

	function send( type, data ) {
		var json = JSON.stringify( {
			id: id,
			type: type,
			data: data ? decycle( data ) : undefined
		} );
		var request = new XMLHttpRequest();
		request.open( "POST", "/api/report", true );
		request.setRequestHeader( "Content-Type", "application/json" );
		request.send( json );
		return request;
	}

	function listen( QUnit ) {

		// Send acknowledgement to the server.
		send( "ack" );

		QUnit.on( "error", function( error ) {
			send( "error", {
				message: error.message,
				name: error.name,
				stack: error.stack
			} );
		} );

		QUnit.on( "testEnd", function( data ) {

			// Don't pass the whole `data`: the reporter does not use it, but
			// `send` reads the passed object recursively and `data.assertions`
			// can contain DOM objects with throwing getters. Keep `data.errors`
			// for failed assertion details.
			send( "testEnd", {
				name: data.name,
				suiteName: data.suiteName,
				status: data.status,
				errors: data.errors
			} );
		} );

		QUnit.on( "runEnd", function( data ) {

			// The reporter only uses the summary. Omit `data.tests` and
			// `data.childSuites` so `send` doesn't walk the full suite tree.
			var request = send( "runEnd", {
				testCounts: data.testCounts,
				runtime: data.runtime,
				status: data.status
			} );
			request.onload = function() {
				if ( request.status === 200 && request.responseText ) {
					try {
						var json = JSON.parse( request.responseText );
						window.location = json.url;
					} catch ( e ) {
						console.error( e );
					}
				}
			};
		} );
	}

	// jquery-ui loads QUnit asynchronously
	if ( typeof QUnit === "undefined" && typeof require !== "undefined" ) {
		require( [ "qunit" ], listen );
	} else {
		listen( QUnit );
	}
} )();
