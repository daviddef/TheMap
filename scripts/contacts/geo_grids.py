"""Irish map grids to WGS84 latitude and longitude, standard library only (Ordnance Survey's published Transverse Mercator inverse, and the
published seven-parameter Helmert shift from Ireland 1965 to WGS84). Used where a register gives eastings and northings, not degrees.

    itm_to_wgs84(e, n)   Irish Transverse Mercator (EPSG:2157), GRS80, accurate to well under a metre against ETRS89
    ig_to_wgs84(e, n)    Irish Grid (EPSG:29902, the older grid Northern Ireland's data still uses), accurate to a few metres
"""
from math import atan2, cos, degrees, pi, radians, sin, sqrt, tan


def _tm_inverse(e, n, a, b, f0, lat0, lon0, e0, n0):
    lat0, lon0 = radians(lat0), radians(lon0)
    n_ = (a - b) / (a + b)
    e2 = 1 - (b * b) / (a * a)

    def meridian(phi):
        return b * f0 * ((1 + n_ + 1.25 * n_ ** 2 + 1.25 * n_ ** 3) * (phi - lat0)
                         - (3 * n_ + 3 * n_ ** 2 + 2.625 * n_ ** 3) * sin(phi - lat0) * cos(phi + lat0)
                         + (1.875 * n_ ** 2 + 1.875 * n_ ** 3) * sin(2 * (phi - lat0)) * cos(2 * (phi + lat0))
                         - (35 / 24) * n_ ** 3 * sin(3 * (phi - lat0)) * cos(3 * (phi + lat0)))

    phi, m = lat0, 0.0
    while True:
        phi = (n - n0 - m) / (a * f0) + phi
        m = meridian(phi)
        if abs(n - n0 - m) < 1e-5:
            break
    nu = a * f0 / sqrt(1 - e2 * sin(phi) ** 2)
    rho = a * f0 * (1 - e2) / (1 - e2 * sin(phi) ** 2) ** 1.5
    eta2 = nu / rho - 1
    t, sec = tan(phi), 1 / cos(phi)
    d = e - e0
    vii = t / (2 * rho * nu)
    viii = t / (24 * rho * nu ** 3) * (5 + 3 * t ** 2 + eta2 - 9 * t ** 2 * eta2)
    ix = t / (720 * rho * nu ** 5) * (61 + 90 * t ** 2 + 45 * t ** 4)
    x = sec / nu
    xi = sec / (6 * nu ** 3) * (nu / rho + 2 * t ** 2)
    xii = sec / (120 * nu ** 5) * (5 + 28 * t ** 2 + 24 * t ** 4)
    xiia = sec / (5040 * nu ** 7) * (61 + 662 * t ** 2 + 1320 * t ** 4 + 720 * t ** 6)
    lat = phi - vii * d ** 2 + viii * d ** 4 - ix * d ** 6
    lon = lon0 + x * d - xi * d ** 3 + xii * d ** 5 - xiia * d ** 7
    return lat, lon


def itm_to_wgs84(e, n):
    lat, lon = _tm_inverse(e, n, 6378137.0, 6356752.314140356, 0.99982, 53.5, -8.0, 600000.0, 750000.0)
    return degrees(lat), degrees(lon)


def _cart(lat, lon, a, b):
    e2 = 1 - (b * b) / (a * a)
    nu = a / sqrt(1 - e2 * sin(lat) ** 2)
    return nu * cos(lat) * cos(lon), nu * cos(lat) * sin(lon), (1 - e2) * nu * sin(lat)


def _geodetic(x, y, z, a, b):
    e2 = 1 - (b * b) / (a * a)
    p = sqrt(x * x + y * y)
    lat = atan2(z, p * (1 - e2))
    for _ in range(10):
        nu = a / sqrt(1 - e2 * sin(lat) ** 2)
        lat = atan2(z + e2 * nu * sin(lat), p)
    return lat, atan2(y, x)


def ig_to_wgs84(e, n):
    lat, lon = _tm_inverse(e, n, 6377340.189, 6356034.447, 1.000035, 53.5, -8.0, 200000.0, 250000.0)
    x, y, z = _cart(lat, lon, 6377340.189, 6356034.447)
    tx, ty, tz = 482.5, -130.6, 564.6                      # Ireland 1965 -> WGS84 (OSi / EPSG:1641)
    s = -8.15e-6
    rx, ry, rz = (v / 3600 * pi / 180 for v in (-1.042, -0.214, -0.631))
    x2 = tx + (1 + s) * (x - rz * y + ry * z)
    y2 = ty + (1 + s) * (rz * x + y - rx * z)
    z2 = tz + (1 + s) * (-ry * x + rx * y + z)
    lat2, lon2 = _geodetic(x2, y2, z2, 6378137.0, 6356752.314245179)
    return degrees(lat2), degrees(lon2)
