/**
 * @param {{
 *   title: React.ReactNode,
 *   subtitle?: React.ReactNode,
 *   children?: React.ReactNode,
 * }} props
 * @returns {JSX.Element}
 */
const BasicPage = ({ title, subtitle, children }) => {
    return (
        <div id="card-page">
            <div className="card-page-body">
                <div className="card-page-header">
                    <h1>{title}</h1>
                    {subtitle && <span>{subtitle}</span>}
                </div>
                {children}
            </div>
            <AppBrand />
        </div>
    );
}

const BlankPage = ({ children }) => {
    return (
        <div id="card-page">
            <div className="card-page-body">
                {children}
            </div>
            <AppBrand />
        </div>
    );
}

const AuthPage = ({ title, subtitle, children }) => {
    return (
        <BasicPage title={title} subtitle={subtitle}>
            {children}
            <PrivacyPolicy />
        </BasicPage>
    );

}


const AppBrand = () => {
    return (
        <a href="/" className="app-brand">
            <img src="/Playfrens_Logo.png" alt="Playfrens Logo" />
            Playfrens
        </a>
    );
}

const PrivacyPolicy = () => {
    return (
        <div className="login-footer">
            <a href="/privacy">Privacy Policy</a>
        </div>
    );
}

const CardPage = { BasicPage, BlankPage, AuthPage, PrivacyPolicy, AppBrand };

export { CardPage }