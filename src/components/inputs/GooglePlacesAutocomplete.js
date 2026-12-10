import debounce from "lodash.debounce";
import PropTypes from "prop-types";
import Qs from "qs";
import React, {
  forwardRef,
  useMemo,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useCallback,
} from "react";
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { MapPin, X } from "lucide-react-native";
import { AppText } from "@/components/texts/AppText";
import GooglePlaceResultItem from "@/components/cards/GooglePlacesResultsList";
import {
  GOOGLE_PLACES_BASE,
  isAuthRefusal,
  placesBaseUrl,
  placesHeaders,
  placesMode,
  primePlacesAuth,
  switchPlacesToProxy,
} from "@/services/places/placesRoute";
const defaultStyles = {
  container: {
    flex: 1,
  },
  textInputContainer: {
    flexDirection: "row",
  },
  textInput: {
    height: 44,
    borderRadius: 5,
    paddingVertical: 5,
    paddingHorizontal: 10,
    fontSize: 15,
    flex: 1,
    marginBottom: 5,
    fontFamily: Platform.OS === "android" ? "Lufga-Regular" : "Lufga-Regular",
  },
  row: {
    padding: 13,
    minHeight: 44,
    flexDirection: "row",
  },
};

export const GooglePlacesAutocomplete = forwardRef((props, ref) => {
  // Kept in refs so a parent re-render can't drop them (they used to be
  // plain locals, so every render forgot in-flight requests and results).
  const resultsRef = useRef([]);
  const requestsRef = useRef([]);
  // Parents pass `query` inline ({...}) — compare by value, not identity,
  // otherwise every parent re-render aborted the search in flight.
  const queryKey = JSON.stringify(props.query || {});

  const onTimeoutFunc = () =>
    console.warn("google places autocomplete: request timeout");
  const onTimeout = props.onTimeout ?? onTimeoutFunc;
  const timeout = props.timeout ?? 20000;

  const hasNavigator = () => {
    if (navigator?.geolocation) {
      return true;
    } else {
      console.warn(
        "If you are using React Native v0.60.0+ you must follow these instructions to enable currentLocation: https://git.io/Jf4AR"
      );
      return false;
    }
  };

  const buildRowsFromResults = useCallback(
    (results, text) => {
      let res = [];
      const shouldDisplayPredefinedPlaces = text
        ? results.length === 0 && text.length === 0
        : results.length === 0;

      const isPredefinedPlaceVisible =
        props.predefinedPlacesAlwaysVisible &&
        props.predefinedPlacesAlwaysVisible === true
          ? true
          : false;

      if (shouldDisplayPredefinedPlaces || isPredefinedPlaceVisible) {
        res = props.predefinedPlaces
          ? [
              ...props.predefinedPlaces.filter(
                (place) => place?.description?.length
              ),
            ]
          : [];

        if (props.currentLocation === true && hasNavigator()) {
          res.unshift({
            description: props.currentLocationLabel,
            isCurrentLocation: true,
          });
        }
      }

      res = res.map((place) => ({
        ...place,
        isPredefinedPlace: true,
      }));

      return [...res, ...results];
    },
    [
      props.currentLocation,
      props.currentLocationLabel,
      props.predefinedPlaces,
      props.predefinedPlacesAlwaysVisible,
    ]
  );

  const getRequestUrl = useCallback((requestUrl) => {
    if (requestUrl) {
      if (requestUrl.useOnPlatform === "all") {
        return requestUrl.url;
      }
      if (requestUrl.useOnPlatform === "web") {
        return Platform.select({
          web: requestUrl.url,
          default: "https://maps.googleapis.com/maps/api",
        });
      }
    } else {
      return "https://maps.googleapis.com/maps/api";
    }
  }, []);

  const getRequestHeaders = (requestUrl) => {
    return requestUrl?.headers || {};
  };

  const setRequestHeaders = (request, headers) => {
    Object.keys(headers).map((headerKey) =>
      request.setRequestHeader(headerKey, headers[headerKey])
    );
  };

  // Base URL + headers for this request: a custom props.requestUrl wins,
  // otherwise Google directly (with app identification) or the Pickars proxy.
  const usingDefaultBase = () => !props.requestUrl || url === GOOGLE_PLACES_BASE;
  const baseUrl = () => (usingDefaultBase() ? placesBaseUrl() : url);
  const headersFor = () => ({ ...(usingDefaultBase() ? placesHeaders() : {}), ...getRequestHeaders(props.requestUrl) });
  const canFallBack = () => usingDefaultBase() && placesMode() === "direct";

  const authRetryRef = useRef(false);
  useEffect(() => {
    primePlacesAuth();
  }, []);

  const [stateText, setStateText] = useState("");
  const [dataSource, setDataSource] = useState(buildRowsFromResults([]));
  const [listViewDisplayed, setListViewDisplayed] = useState(
    props.listViewDisplayed === "auto" ? false : props.listViewDisplayed
  );
  const [url, setUrl] = useState(getRequestUrl(props.requestUrl));
  const [listLoaderDisplayed, setListLoaderDisplayed] = useState(false);

  const inputRef = useRef();

  useEffect(() => {
    setUrl(getRequestUrl(props.requestUrl));
  }, [getRequestUrl, props.requestUrl]);

  useEffect(() => {
    _handleChangeText(stateText);
    return () => {
      _abortRequests();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey]);

  useEffect(() => {
    setDataSource(buildRowsFromResults([]));
  }, [buildRowsFromResults, props.predefinedPlaces]);

  useImperativeHandle(ref, () => ({
    setAddressText: (address) => {
      setStateText(address);
    },
    getAddressText: () => stateText,
    blur: () => inputRef.current?.blur(),
    focus: () => inputRef.current?.focus(),
    isFocused: () => inputRef.current?.isFocused(),
    clear: () => inputRef.current?.clear(),
    getCurrentLocation,
  }));

  const requestShouldUseWithCredentials = () =>
    url === "https://maps.googleapis.com/maps/api";

  const _abortRequests = () => {
    requestsRef.current.map((i) => {
      i.onreadystatechange = null;
      i.abort();
    });
    requestsRef.current = [];
  };

  const supportedPlatform = () => {
    if (Platform.OS === "web" && !props.requestUrl) {
      console.warn(
        "This library cannot be used for the web unless you specify the requestUrl prop. See https://git.io/JflFv for more for details."
      );
      return false;
    } else {
      return true;
    }
  };

  const getCurrentLocation = () => {
    let options = {
      enableHighAccuracy: false,
      timeout: 20000,
      maximumAge: 1000,
    };

    if (props.enableHighAccuracyLocation && Platform.OS === "android") {
      options = {
        enableHighAccuracy: true,
        timeout: 20000,
      };
    }

    if (!navigator?.geolocation) {
      console.warn("Geolocation is not available");
      return;
    }

    const getCurrentPosition = navigator.geolocation.getCurrentPosition;

    getCurrentPosition &&
      getCurrentPosition(
        (position) => {
          if (props.nearbyPlacesAPI === "None") {
            let currentLocation = {
              description: props.currentLocationLabel,
              geometry: {
                location: {
                  lat: position.coords.latitude,
                  lng: position.coords.longitude,
                },
              },
            };

            _disableRowLoaders();
            props.onPress(currentLocation, currentLocation);
          } else {
            _requestNearby(position.coords.latitude, position.coords.longitude);
          }
        },
        (error) => {
          _disableRowLoaders();
          console.error(error.message);
        },
        options
      );
  };

  const _onPress = (rowData) => {
    if (rowData.isPredefinedPlace !== true && props.fetchDetails === true) {
      if (rowData.isLoading === true) {
        return;
      }

      Keyboard.dismiss();
      _abortRequests();
      _enableRowLoader(rowData);

      const request = new XMLHttpRequest();
      requestsRef.current.push(request);
      request.timeout = props.timeout ?? 20000;
      request.ontimeout = props.onTimeout ?? onTimeoutFunc;

      request.onreadystatechange = () => {
        if (request.readyState !== 4) return;

        if (request.status === 200) {
          const responseJSON = JSON.parse(request.responseText);

          if (responseJSON.status === "OK") {
            const details = responseJSON.result;
            _disableRowLoaders();
            _onBlur();

            setStateText(_renderDescription(rowData));

            delete rowData.isLoading;
            props.onPress(rowData, details);
          } else {
            _disableRowLoaders();
            console.warn(`[Places] details ${responseJSON.status} via ${placesMode()}: ${responseJSON.error_message || "no message"}`);
            if (isAuthRefusal(responseJSON.status) && canFallBack() && switchPlacesToProxy(responseJSON.status)) {
              delete rowData.isLoading;
              _onPress(rowData);
              return;
            }

            if (props.autoFillOnNotFound) {
              setStateText(_renderDescription(rowData));
              delete rowData.isLoading;
            }

            if (!props.onNotFound) {
              console.warn(
                "google places autocomplete: " + responseJSON.status
              );
            } else {
              props.onNotFound(responseJSON);
            }
          }
        } else {
          _disableRowLoaders();

          if (!props.onFail) {
            console.warn(
              "google places autocomplete: request could not be completed or has been aborted"
            );
          } else {
            props.onFail("request could not be completed or has been aborted");
          }
        }
      };

      request.open(
        "GET",
        `${baseUrl()}/place/details/json?` +
          Qs.stringify({
            key: props.query.key,
            placeid: rowData.place_id,
            language: props.query.language,
            ...props.GooglePlacesDetailsQuery,
          })
      );

      request.withCredentials = false;
      setRequestHeaders(request, headersFor());

      request.send();
    } else if (rowData.isCurrentLocation === true) {
      _enableRowLoader(rowData);

      setStateText(_renderDescription(rowData));

      delete rowData.isLoading;
      getCurrentLocation();
    } else {
      setStateText(_renderDescription(rowData));

      _onBlur();
      delete rowData.isLoading;
      let predefinedPlace = _getPredefinedPlace(rowData);

      props.onPress(predefinedPlace, predefinedPlace);
    }
  };

  const _enableRowLoader = (rowData) => {
    let rows = buildRowsFromResults(resultsRef.current);
    for (let i = 0; i < rows.length; i++) {
      if (
        rows[i].place_id === rowData.place_id ||
        (rows[i].isCurrentLocation === true &&
          rowData.isCurrentLocation === true)
      ) {
        rows[i].isLoading = true;
        setDataSource(rows);
        break;
      }
    }
  };

  const _disableRowLoaders = () => {
    for (let i = 0; i < resultsRef.current.length; i++) {
      if (resultsRef.current[i].isLoading === true) {
        resultsRef.current[i].isLoading = false;
      }
    }

    setDataSource(buildRowsFromResults(resultsRef.current));
  };

  const _getPredefinedPlace = (rowData) => {
    if (rowData.isPredefinedPlace !== true) {
      return rowData;
    }

    for (let i = 0; i < props.predefinedPlaces.length; i++) {
      if (props.predefinedPlaces[i].description === rowData.description) {
        return props.predefinedPlaces[i];
      }
    }

    return rowData;
  };

  const _filterResultsByTypes = (unfilteredResults, types) => {
    if (types.length === 0) return unfilteredResults;

    const results = [];
    for (let i = 0; i < unfilteredResults.length; i++) {
      let found = false;

      for (let j = 0; j < types.length; j++) {
        if (unfilteredResults[i].types.indexOf(types[j]) !== -1) {
          found = true;
          break;
        }
      }

      if (found === true) {
        results.push(unfilteredResults[i]);
      }
    }
    return results;
  };

  const _requestNearby = (latitude, longitude) => {
    _abortRequests();

    if (
      latitude !== undefined &&
      longitude !== undefined &&
      latitude !== null &&
      longitude !== null
    ) {
      const request = new XMLHttpRequest();
      requestsRef.current.push(request);
      request.timeout = props.timeout;
      request.ontimeout = props.onTimeout;
      request.onreadystatechange = () => {
        if (request.readyState !== 4) {
          setListLoaderDisplayed(true);
          return;
        }

        setListLoaderDisplayed(false);
        if (request.status === 200) {
          const responseJSON = JSON.parse(request.responseText);

          _disableRowLoaders();

          if (typeof responseJSON.results !== "undefined") {
            var results = [];
            if (props.nearbyPlacesAPI === "GoogleReverseGeocoding") {
              results = _filterResultsByTypes(
                responseJSON.results,
                props.filterReverseGeocodingByTypes
              );
            } else {
              results = responseJSON.results;
            }

            setDataSource(buildRowsFromResults(results));
          }
        }
      };

      let requestUrl = "";
      if (props.nearbyPlacesAPI === "GoogleReverseGeocoding") {
        requestUrl =
          `${baseUrl()}/geocode/json?` +
          Qs.stringify({
            latlng: latitude + "," + longitude,
            key: props.query.key,
            ...props.GoogleReverseGeocodingQuery,
          });
      } else {
        requestUrl =
          `${baseUrl()}/place/nearbysearch/json?` +
          Qs.stringify({
            location: latitude + "," + longitude,
            key: props.query.key,
            ...props.GooglePlacesSearchQuery,
          });
      }

      request.open("GET", requestUrl);

      request.withCredentials = false;
      setRequestHeaders(request, headersFor());

      request.send();
    } else {
      resultsRef.current = [];
      setDataSource(buildRowsFromResults([]));
    }
  };

  const _request = (text) => {
    _abortRequests();
    if (!url) {
      return;
    }

    const isSearchTerm = text
      ? props.minLength && text.length >= props.minLength
        ? true
        : text.length >= 0
      : false;

    if (supportedPlatform() && isSearchTerm) {
      const request = new XMLHttpRequest();
      requestsRef.current.push(request);

      request.timeout = timeout;
      request.ontimeout = onTimeout;
      request.onreadystatechange = () => {
        if (request.readyState !== 4) {
          setListLoaderDisplayed(true);
          return;
        }

        setListLoaderDisplayed(false);
        if (request.status !== 200) {
          console.warn(`[Places] autocomplete HTTP ${request.status} via ${placesMode()}`);
          if (canFallBack() && switchPlacesToProxy(`HTTP ${request.status}`)) requestRef.current(text);
          // Signed-in token wasn't loaded yet (or was refreshed) → load it and retry once.
          else if (request.status === 401 && !authRetryRef.current) {
            authRetryRef.current = true;
            primePlacesAuth().then(() => requestRef.current(text));
          }
          return;
        }
        if (request.status === 200) {
          authRetryRef.current = false;
          let responseJSON = {};
          try {
            responseJSON = JSON.parse(request.responseText);
          } catch {
            console.warn("[Places] autocomplete: response wasn't JSON");
            return;
          }
          if (responseJSON.status && !["OK", "ZERO_RESULTS"].includes(responseJSON.status)) {
            // e.g. REQUEST_DENIED / OVER_QUERY_LIMIT — make it visible in the logs.
            console.warn(`[Places] ${responseJSON.status} via ${placesMode()}: ${responseJSON.error_message || "no message"}`);
            if (isAuthRefusal(responseJSON.status) && canFallBack() && switchPlacesToProxy(responseJSON.status)) {
              requestRef.current(text);
              return;
            }
          }
          if (typeof responseJSON.predictions !== "undefined") {
            const results =
              props.nearbyPlacesAPI === "GoogleReverseGeocoding"
                ? _filterResultsByTypes(
                    responseJSON.predictions,
                    props.filterReverseGeocodingByTypes
                  )
                : responseJSON.predictions;

            resultsRef.current = results;
            setDataSource(buildRowsFromResults(results, text));
          }
        }
      };

      if (props.preProcess) {
        setStateText(props.preProcess(text));
      }

      request.open(
        "GET",
        `${baseUrl()}/place/autocomplete/json?input=` +
          encodeURIComponent(text) +
          "&" +
          Qs.stringify(props.query)
      );

      request.withCredentials = false;
      setRequestHeaders(request, headersFor());

      request.send();
    } else {
      resultsRef.current = [];
      setDataSource(buildRowsFromResults([]));
    }
  };

  // Always call the latest _request, but keep one debounce timer.
  const requestRef = useRef(_request);
  requestRef.current = _request;
  const debounceData = useMemo(
    () => debounce((t) => requestRef.current(t), props.debounce),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryKey, url, props.debounce]
  );

  const _onChangeText = (text) => {
    setStateText(text);
    debounceData(text);
  };

  const _handleChangeText = (text) => {
    _onChangeText(text);

    const onChangeText = props?.textInputProps?.onChangeText;

    if (onChangeText) {
      onChangeText(text);
    }
  };

  const _getRowLoader = () => {
    return <ActivityIndicator animating={true} size="small" />;
  };

  const _renderDescription = (rowData) => {
    if (props.renderDescription) {
      return props.renderDescription(rowData);
    }

    return rowData.description || rowData.formatted_address || rowData.name;
  };
  const _renderSecondaryText = (rowData) => {
    if (props.renderSecondaryText) {
      return props.renderSecondaryText(rowData);
    }

    // Priority: structured_formatting.secondary_text (best for Google Places)
    if (rowData.structured_formatting?.secondary_text) {
      return rowData.structured_formatting.secondary_text;
    }

    // Fallbacks
    return (
      rowData.formatted_address || rowData.vicinity || rowData.description || ""
    );
  };
  const _renderLeftButton = () => {
    if (props.renderLeftButton) {
      return props.renderLeftButton();
    }
    return null;
  };

  const _renderRightButton = () => {
    if (props.renderRightButton) {
      return props.renderRightButton();
    }
    return null;
  };

  const _renderRow = useCallback(
    (rowData = {}, index) => {
      const title = _renderDescription(rowData);
      const secondaryText =
        rowData?.prediction?.structured_formatting?.secondary_text;
      const subtitle = _renderSecondaryText(rowData);

      return (
        <GooglePlaceResultItem
          title={title}
          subtitle={subtitle}
          onPress={() => _onPress(rowData)}
          onRemove={() => console.log("Removed:", rowData)}
        />
      );
    },
    [props]
  );

  const _onBlur = (e) => {
    if (e && isNewFocusInAutocompleteResultList(e)) return;

    if (!props.keepResultsAfterBlur) {
      // Wait a beat so a tap on a suggestion lands before the list closes.
      if (e) setTimeout(() => setListViewDisplayed(false), 250);
      else setListViewDisplayed(false);
    }
    inputRef?.current?.blur();
  };

  const _onFocus = () => setListViewDisplayed(true);

  const isNewFocusInAutocompleteResultList = ({ relatedTarget }) => {
    if (!relatedTarget) return false;

    var node = relatedTarget.parentNode;

    while (node) {
      if (node.id === "result-list-id") return true;
      node = node.parentNode;
    }

    return false;
  };

  const _getFlatList = useCallback(() => {
    if (stateText !== "" && listViewDisplayed === true) {
      return (
        <View style={{ zIndex: 10, paddingTop: 8 }}>
          {[...dataSource].slice(0, 5).map((item, index) => {
            return _renderRow(item, index);
          })}
        </View>
      );
    }

    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataSource, listViewDisplayed, stateText]);

  // Fixed safe destructuring
  const textInputProps = props.textInputProps ?? {};
  let {
    onFocus,
    onBlur,
    onChangeText,
    clearButtonMode,
    InputComp,
    ...userProps
  } = textInputProps;

  const TextInputComp = InputComp || TextInput;

  return (
    <View
      style={[
        props.suppressDefaultStyles ? {} : defaultStyles.container,
        props.styles.container,
      ]}
      pointerEvents="box-none"
    >
      {!props.textInputHide && (
        <View
          style={[
            props.suppressDefaultStyles ? {} : defaultStyles.textInputContainer,
            props.styles.textInputContainer,
          ]}
        >
          {_renderLeftButton()}
          <TextInputComp
            ref={inputRef}
            style={[
              props.suppressDefaultStyles ? {} : defaultStyles.textInput,
              props.styles.textInput,
              { letterSpacing: 0 },
            ]}
            value={stateText}
            placeholder={props.placeholder}
            onFocus={
              onFocus
                ? (e) => {
                    _onFocus();
                    onFocus(e);
                  }
                : _onFocus
            }
            onBlur={
              onBlur
                ? (e) => {
                    _onBlur(e);
                    onBlur(e);
                  }
                : _onBlur
            }
            clearButtonMode={clearButtonMode || "while-editing"}
            onChangeText={_handleChangeText}
            {...userProps}
          />
          {_renderRightButton()}
        </View>
      )}
      {props.inbetweenCompo}
      {_getFlatList()}
      {props.children}
    </View>
  );
});

GooglePlacesAutocomplete.propTypes = {
  autoFillOnNotFound: PropTypes.bool,
  currentLocation: PropTypes.bool,
  currentLocationLabel: PropTypes.string,
  debounce: PropTypes.number,
  disableScroll: PropTypes.bool,
  enableHighAccuracyLocation: PropTypes.bool,
  enablePoweredByContainer: PropTypes.bool,
  fetchDetails: PropTypes.bool,
  filterReverseGeocodingByTypes: PropTypes.array,
  GooglePlacesDetailsQuery: PropTypes.object,
  GooglePlacesSearchQuery: PropTypes.object,
  GoogleReverseGeocodingQuery: PropTypes.object,
  inbetweenCompo: PropTypes.object,
  isRowScrollable: PropTypes.bool,
  keyboardShouldPersistTaps: PropTypes.oneOf(["never", "always", "handled"]),
  listEmptyComponent: PropTypes.element,
  listLoaderComponent: PropTypes.element,
  listHoverColor: PropTypes.string,
  listUnderlayColor: PropTypes.string,
  listViewDisplayed: PropTypes.oneOfType([
    PropTypes.bool,
    PropTypes.oneOf(["auto"]),
  ]),
  keepResultsAfterBlur: PropTypes.bool,
  minLength: PropTypes.number,
  nearbyPlacesAPI: PropTypes.string,
  numberOfLines: PropTypes.number,
  onFail: PropTypes.func,
  onNotFound: PropTypes.func,
  onPress: PropTypes.func,
  onTimeout: PropTypes.func,
  placeholder: PropTypes.string,
  predefinedPlaces: PropTypes.array,
  predefinedPlacesAlwaysVisible: PropTypes.bool,
  preProcess: PropTypes.func,
  query: PropTypes.object,
  renderDescription: PropTypes.func,
  renderHeaderComponent: PropTypes.func,
  renderLeftButton: PropTypes.func,
  renderRightButton: PropTypes.func,
  renderRow: PropTypes.func,
  requestUrl: PropTypes.shape({
    url: PropTypes.string,
    useOnPlatform: PropTypes.oneOf(["web", "all"]),
    headers: PropTypes.objectOf(PropTypes.string),
  }),
  styles: PropTypes.object,
  suppressDefaultStyles: PropTypes.bool,
  textInputHide: PropTypes.bool,
  textInputProps: PropTypes.object,
  timeout: PropTypes.number,
};

GooglePlacesAutocomplete.defaultProps = {
  autoFillOnNotFound: false,
  currentLocation: false,
  currentLocationLabel: "Current location",
  debounce: 0,
  disableScroll: false,
  enableHighAccuracyLocation: true,
  enablePoweredByContainer: true,
  fetchDetails: false,
  filterReverseGeocodingByTypes: [],
  GooglePlacesDetailsQuery: {},
  GooglePlacesSearchQuery: {
    rankby: "distance",
    type: "restaurant",
  },
  GoogleReverseGeocodingQuery: {},
  isRowScrollable: true,
  keyboardShouldPersistTaps: "always",
  // listHoverColor: "#ececec",
  // listUnderlayColor: "#c8c7cc",
  listViewDisplayed: "auto",
  keepResultsAfterBlur: false,
  minLength: 0,
  nearbyPlacesAPI: "GooglePlacesSearch",
  numberOfLines: 1,
  onFail: () => {},
  onNotFound: () => {},
  onPress: () => {},
  onTimeout: () => console.warn("google places autocomplete: request timeout"),
  placeholder: "",
  predefinedPlaces: [],
  predefinedPlacesAlwaysVisible: false,
  query: {
    key: "missing api key",
    language: "en",
    types: "geocode",
  },
  styles: {},
  suppressDefaultStyles: false,
  textInputHide: false,
  textInputProps: {},
  timeout: 20000,
};

GooglePlacesAutocomplete.displayName = "GooglePlacesAutocomplete";

export default { GooglePlacesAutocomplete };
