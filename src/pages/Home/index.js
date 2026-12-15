import { useContext, useMemo, useState } from "react";
import { Container } from "react-bootstrap";
import Card from "../../components/Card";
import AddGroup from "./Sections/AddGroup";
import GroupCard from "./Sections/GroupCard";
import { AuthContext } from "../../components/Authentication/AuthProvider";
import { DataContext } from "../../components/Authentication/DataProvider";
import AddButton from "../../components/AddButton";
import Loader from "../../components/Loader";
import img1 from "../../assets/images/i5.jpeg"
import img2 from "../../assets/images/p3.jpeg"
import img3 from "../../assets/images/t3.jpeg"
import { legacyListToRecords } from "../../lib/legacyTransactions";
import { balancesForUser, totalShare } from "../../lib/balances";
import { formatINR } from "../../lib/money";

const colorss = ["#B794F4", "#c5fb9d", "#f5a9b8", "#faf089", "#90D2DA", "#FEB2B2", "#FBD38D", "#DA90CB", "#DB90CB"]

const Home = () => {
    const { user } = useContext(AuthContext);
    // Groups come from the shared data, so a new group shows up as soon as it is added.
    const { transactions, groups, groupsLoading: loading } = useContext(DataContext);
    const [show, setShow] = useState(false);
    const handleClose = () => setShow(false);
    const handleShow = () => setShow(true);

    // Bugs 1, 2 and 4: settled shares no longer count as owed, a payer is owed
    // everyone else's share, and the maths is done in whole paise.
    const amount = useMemo(() => {
        const records = legacyListToRecords(transactions);
        const { youOwe, youAreOwed } = balancesForUser(records, user.uid);
        return {
            total: totalShare(records, user.uid),
            iOwe: youOwe,
            peopleOwe: youAreOwed,
        };
    }, [transactions, user])

    // const [spent, setSpent] = useState(0);
    // const [remain, setRemain] = useState(0);
    // const spentLink = "/";
    // const remainLink = "/";

    return (
        <>
            <Container id="feedback">
                <Card
                    className="fbcard"
                    imgUrl={img3}
                    head="Total Expenditure"
                    text={formatINR(amount.total)}
                    textColor={'info'}
                    link="/transaction"
                />
                <Card
                    className="fbcard"
                    imgUrl={img2}
                    head="I OWE PEOPLE"
                    text={formatINR(amount.iOwe)}
                    textColor={'danger'}
                    link="/transaction"
                />
                <Card
                    className="fbcard"
                    imgUrl={img1}
                    head="PEOPLE OWE ME"
                    text={formatINR(amount.peopleOwe)}
                    textColor={'success'}
                    link="/user"
                />
            </Container>
            <br />
            <Container id="content">
                <div className="groups-wrapper">
                    <AddButton handler={handleShow} />
                    {show && <AddGroup show={show} handleClose={handleClose} />}
                    {loading ? <Loader /> :
                        groups?.map((group, key) => (
                            <GroupCard id={group.id} data={group.data} key={group.id} color={key} colorss={colorss} />
                        ))}
                </div>
            </Container>
        </>
    );
};

export default Home;
